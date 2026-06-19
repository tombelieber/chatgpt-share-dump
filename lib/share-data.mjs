import fs from 'node:fs';
import vm from 'node:vm';
import {ensureAbsolute, isoWithOffset} from './utils.mjs';

const SPECIAL_VALUES = {
  [-1]: null,
  [-2]: Number.NaN,
  [-3]: Number.POSITIVE_INFINITY,
  [-4]: Number.NEGATIVE_INFINITY,
  [-5]: undefined,
};

export async function readHtml(args) {
  if (args.raw) return fs.readFileSync(ensureAbsolute(args.raw, '--raw'), 'utf8');
  const response = await fetch(args.url, {
    headers: {
      'user-agent': 'Mozilla/5.0 chatgpt-share-transcript-dump',
      accept: 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch share URL: HTTP ${response.status} ${response.statusText}`);
  }
  return await response.text();
}

export function captureStreamChunks(html) {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const chunks = [];
  const context = {
    window: {
      __reactRouterContext: {
        streamController: {
          enqueue: (chunk) => chunks.push(chunk),
          close: () => {},
        },
      },
    },
    requestAnimationFrame: () => {},
    performance: {now: () => 0},
    Promise,
  };
  vm.createContext(context);

  for (const script of scripts) {
    if (!script.includes('__reactRouterContext.streamController.enqueue')) continue;
    vm.runInContext(script, context, {timeout: 10_000});
  }

  const jsonChunk = chunks.find((chunk) => chunk.trim().startsWith('['));
  if (!jsonChunk) {
    throw new Error('Could not find React Router data stream chunk');
  }
  return JSON.parse(jsonChunk);
}

export function decodeIndexedValues(values) {
  const cache = new Map();

  function decodeReference(value) {
    if (typeof value === 'number' && Number.isInteger(value)) {
      if (value < 0) return SPECIAL_VALUES[value];
      return decodeAt(value);
    }
    if (Array.isArray(value)) return value.map(decodeReference);
    if (value && typeof value === 'object') return decodeObject(value);
    return value;
  }

  function decodeObject(value) {
    const output = {};
    for (const [encodedKey, encodedValue] of Object.entries(value)) {
      const key = /^_\d+$/.test(encodedKey) ? decodeAt(Number(encodedKey.slice(1))) : encodedKey;
      output[key] = decodeReference(encodedValue);
    }
    return output;
  }

  function decodeAt(index) {
    if (cache.has(index)) return cache.get(index);
    const value = values[index];
    if (Array.isArray(value)) {
      const output = [];
      cache.set(index, output);
      for (const item of value) output.push(decodeReference(item));
      return output;
    }
    if (value && typeof value === 'object') {
      const output = {};
      cache.set(index, output);
      for (const [encodedKey, encodedValue] of Object.entries(value)) {
        const key = /^_\d+$/.test(encodedKey) ? decodeAt(Number(encodedKey.slice(1))) : encodedKey;
        output[key] = decodeReference(encodedValue);
      }
      return output;
    }
    return value;
  }

  return decodeAt(0);
}

export function getShareData(decoded) {
  const loaderData = decoded?.loaderData ?? {};
  for (const [routeName, route] of Object.entries(loaderData)) {
    const data = route?.serverResponse?.data;
    if (data?.linear_conversation) return {routeName, route, data};
  }
  throw new Error('Decoded stream did not contain serverResponse.data.linear_conversation');
}

function textFromContent(content) {
  if (!content || !Array.isArray(content.parts)) return '';
  return content.parts.filter((part) => typeof part === 'string').join('\n').trim();
}

function imageParts(content) {
  if (!content || !Array.isArray(content.parts)) return [];
  return content.parts.filter((part) => part && part.content_type === 'image_asset_pointer');
}

function attachmentObjects(message) {
  const attachments = message.metadata?.attachments ?? [];
  const assets = imageParts(message.content);
  return attachments.map((attachment, index) => {
    const asset = assets.find((part) => part.asset_pointer?.includes(attachment.id)) ?? assets[index] ?? null;
    return {
      name: attachment.name ?? attachment.id ?? `attachment-${index + 1}`,
      dimensions: attachment.width && attachment.height ? `${attachment.width}x${attachment.height}` : '',
      bytes: attachment.size ?? '',
      library_file_id: attachment.library_file_id ?? '',
      asset_pointer: asset?.asset_pointer ?? '',
    };
  });
}

function generatedAssetObjects(message) {
  return imageParts(message.content).map((asset, index) => ({
    name: `image-${index + 1}`,
    title: message.metadata?.image_gen_title ?? '',
    dimensions: asset.width && asset.height ? `${asset.width}x${asset.height}` : '',
    bytes: asset.size_bytes ?? '',
    library_file_id: '',
    asset_pointer: asset.asset_pointer ?? '',
  }));
}

export function mediaLine(row) {
  return [
    row.name,
    row.dimensions,
    row.bytes ? `${row.bytes} bytes` : '',
    row.library_file_id ? `library_file_id=${row.library_file_id}` : '',
    row.asset_pointer ? `asset=${row.asset_pointer}` : '',
  ].filter(Boolean).join(' | ');
}

function userTurn(message) {
  const attachments = attachmentObjects(message);
  const text = textFromContent(message.content);
  if (!text && attachments.length === 0) return null;
  return {
    role: 'User',
    message_id: message.id,
    create_time: message.create_time ?? null,
    update_time: message.update_time ?? null,
    content_type: message.content?.content_type ?? null,
    dictation: Boolean(message.metadata?.dictation),
    dictation_asset_pointer: message.metadata?.dictation_asset_pointer ?? null,
    attachments,
    text,
  };
}

function assistantTurn(message, thoughtRecap) {
  const text = textFromContent(message.content);
  if (!text) return null;
  return {
    role: 'ChatGPT',
    message_id: message.id,
    create_time: message.create_time ?? null,
    update_time: message.update_time ?? null,
    content_type: message.content?.content_type ?? null,
    thought_recap: thoughtRecap ?? null,
    text,
  };
}

function generatedImageTurn(message) {
  const generatedAssets = generatedAssetObjects(message);
  if (generatedAssets.length === 0) return null;
  return {
    role: 'Generated Image',
    message_id: message.id,
    create_time: message.create_time ?? null,
    update_time: message.update_time ?? null,
    content_type: message.content?.content_type ?? null,
    title: message.metadata?.image_gen_title ?? null,
    generated_assets: generatedAssets,
    text: textFromContent(message.content),
  };
}

export function extractTurns(data, offsetMinutes) {
  const turns = [];
  let pendingThoughtRecap = null;

  for (const node of data.linear_conversation ?? []) {
    const message = node.message;
    if (!message) continue;

    if (message.content?.content_type === 'reasoning_recap') {
      pendingThoughtRecap = message.content.content ?? null;
      continue;
    }

    if (message.author?.role === 'user') {
      const turn = userTurn(message);
      if (turn) turns.push(turn);
      pendingThoughtRecap = null;
      continue;
    }

    if (
      message.author?.role === 'assistant' &&
      message.channel === 'final' &&
      message.content?.content_type === 'text' &&
      message.status === 'finished_successfully'
    ) {
      const turn = assistantTurn(message, pendingThoughtRecap);
      if (turn) turns.push(turn);
      pendingThoughtRecap = null;
      continue;
    }

    if (
      message.author?.role === 'tool' &&
      message.channel === 'final' &&
      message.content?.content_type === 'multimodal_text' &&
      message.metadata?.ghostrider?.status === 'final'
    ) {
      const turn = generatedImageTurn(message);
      if (turn) turns.push(turn);
      pendingThoughtRecap = null;
    }
  }

  return turns.map((turn, index) => ({
    index: index + 1,
    ...turn,
    create_time_hkt: isoWithOffset(turn.create_time, offsetMinutes),
    update_time_hkt: isoWithOffset(turn.update_time, offsetMinutes),
  }));
}
