import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(SCRIPT_DIRECTORY, '..');
const I18N_ROOT = path.join(FRONTEND_ROOT, 'src', 'i18n', 'locales');
const MANIFEST_PATH = path.join(FRONTEND_ROOT, '.i18n-service-manifest.json');
const SOURCE_LOCALE = 'en';
const JSON_INDENT = 2;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, JSON_INDENT)}\n`);
}

function collectJsonFiles(rootDirectory, currentDirectory = rootDirectory, files = []) {
  if (!fs.existsSync(currentDirectory)) return files;

  for (const entry of fs.readdirSync(currentDirectory, { withFileTypes: true })) {
    const absolutePath = path.join(currentDirectory, entry.name);
    if (entry.isDirectory()) collectJsonFiles(rootDirectory, absolutePath, files);
    else if (entry.isFile() && entry.name.endsWith('.json')) files.push(path.relative(rootDirectory, absolutePath));
  }

  return files.sort();
}

function collectStrings(value, strings = new Set()) {
  if (typeof value === 'string') strings.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, strings));
  else if (isPlainObject(value)) Object.values(value).forEach((item) => collectStrings(item, strings));
  return strings;
}

function collectTranslationMemory(sourceNode, localeNode, memory) {
  if (typeof sourceNode === 'string' && typeof localeNode === 'string') {
    if (localeNode.trim() && localeNode !== sourceNode) memory.set(sourceNode, localeNode);
  } else if (Array.isArray(sourceNode) && Array.isArray(localeNode)) {
    for (let index = 0; index < Math.min(sourceNode.length, localeNode.length); index += 1) {
      collectTranslationMemory(sourceNode[index], localeNode[index], memory);
    }
  } else if (isPlainObject(sourceNode) && isPlainObject(localeNode)) {
    for (const key of Object.keys(sourceNode)) {
      if (key in localeNode) collectTranslationMemory(sourceNode[key], localeNode[key], memory);
    }
  }
}

function deepEqual(left, right) {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => deepEqual(item, right[index]))
    );
  }
  if (!isPlainObject(left) || !isPlainObject(right)) return false;
  const leftKeys = Object.keys(left);
  return (
    leftKeys.length === Object.keys(right).length &&
    leftKeys.every((key) => key in right && deepEqual(left[key], right[key]))
  );
}

function syncNode(sourceNode, localeNode, memory, sourceStrings) {
  if (typeof sourceNode === 'string') {
    if (typeof localeNode === 'string' && localeNode !== sourceNode && !sourceStrings.has(localeNode))
      return localeNode;
    return memory.get(sourceNode) ?? sourceNode;
  }
  if (Array.isArray(sourceNode)) {
    const localeArray = Array.isArray(localeNode) ? localeNode : [];
    return sourceNode.map((item, index) => syncNode(item, localeArray[index], memory, sourceStrings));
  }
  if (!isPlainObject(sourceNode)) return sourceNode;

  const localeObject = isPlainObject(localeNode) ? localeNode : {};
  return Object.fromEntries(
    Object.keys(sourceNode).map((key) => [key, syncNode(sourceNode[key], localeObject[key], memory, sourceStrings)]),
  );
}

function removeEmptyDirectories(directory, stopDirectory) {
  let currentDirectory = directory;
  while (
    path.resolve(currentDirectory).startsWith(path.resolve(stopDirectory)) &&
    path.resolve(currentDirectory) !== path.resolve(stopDirectory)
  ) {
    if (!fs.existsSync(currentDirectory) || fs.readdirSync(currentDirectory).length > 0) break;
    fs.rmdirSync(currentDirectory);
    currentDirectory = path.dirname(currentDirectory);
  }
}

function syncLocale(localeName, sourceLocaleDirectory, sourceFiles, manifest) {
  const localeDirectory = path.join(I18N_ROOT, localeName);
  fs.mkdirSync(localeDirectory, { recursive: true });

  const memory = new Map();
  const sourceStrings = new Set();
  for (const relativePath of sourceFiles) {
    const sourceNode = readJson(path.join(sourceLocaleDirectory, relativePath));
    collectStrings(sourceNode, sourceStrings);
    const localePath = path.join(localeDirectory, relativePath);
    if (fs.existsSync(localePath)) collectTranslationMemory(sourceNode, readJson(localePath), memory);
  }

  const sourceSet = new Set(sourceFiles);
  let removed = 0;
  let created = 0;
  let updated = 0;

  for (const relativePath of collectJsonFiles(localeDirectory)) {
    if (!sourceSet.has(relativePath)) {
      const removedPath = path.join(localeDirectory, relativePath);
      recordFileChange(manifest, removedPath);
      fs.rmSync(removedPath);
      removeEmptyDirectories(path.dirname(removedPath), localeDirectory);
      removed += 1;
    }
  }

  for (const relativePath of sourceFiles) {
    const sourcePath = path.join(sourceLocaleDirectory, relativePath);
    const localePath = path.join(localeDirectory, relativePath);
    const nextNode = syncNode(
      readJson(sourcePath),
      fs.existsSync(localePath) ? readJson(localePath) : undefined,
      memory,
      sourceStrings,
    );

    if (!fs.existsSync(localePath)) {
      recordFileChange(manifest, localePath);
      writeJson(localePath, nextNode);
      created += 1;
    } else if (!deepEqual(readJson(localePath), nextNode)) {
      recordFileChange(manifest, localePath);
      writeJson(localePath, nextNode);
      updated += 1;
    }
  }

  return { created, updated, removed };
}

function replaceExactValues(searchText, replacementText, localeNames, manifest) {
  if (!searchText) throw new Error('Usage: replace --search <text> --replace <text> [locale...]');
  let changedFiles = 0;
  let changedValues = 0;

  for (const localeName of localeNames) {
    const localeDirectory = path.join(I18N_ROOT, localeName);
    if (!fs.existsSync(localeDirectory)) continue;

    for (const relativePath of collectJsonFiles(localeDirectory)) {
      const filePath = path.join(localeDirectory, relativePath);
      const originalJson = readJson(filePath);
      let fileChanged = false;

      function replaceNode(node) {
        if (typeof node === 'string') {
          if (node === searchText) {
            fileChanged = true;
            changedValues += 1;
            return replacementText;
          }
          return node;
        }
        if (Array.isArray(node)) return node.map(replaceNode);
        if (isPlainObject(node)) {
          return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, replaceNode(value)]));
        }
        return node;
      }

      const nextJson = replaceNode(originalJson);
      if (fileChanged) {
        recordFileChange(manifest, filePath);
        writeJson(filePath, nextJson);
        changedFiles += 1;
      }
    }
  }

  return { changedFiles, changedValues };
}

function parseArguments(argumentsList) {
  const command = argumentsList.includes('replace') ? 'replace' : argumentsList.includes('--undo') ? 'undo' : 'sync';
  const flags = new Map();
  const locales = [];

  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (argument === 'sync' || argument === 'replace' || argument === '--undo') continue;
    if (argument.startsWith('--')) {
      const flagName = argument.slice(2);
      const nextArgument = argumentsList[index + 1];
      if (nextArgument && !nextArgument.startsWith('--') && nextArgument !== 'sync' && nextArgument !== 'replace') {
        flags.set(flagName, nextArgument);
        index += 1;
      } else {
        flags.set(flagName, true);
      }
    } else {
      locales.push(argument);
    }
  }

  return { command, flags, locales };
}

function discoverLocales(requestedLocales) {
  if (requestedLocales.length > 0) return [...new Set(requestedLocales)].filter((locale) => locale !== SOURCE_LOCALE);
  if (!fs.existsSync(I18N_ROOT)) return [];
  return fs
    .readdirSync(I18N_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== SOURCE_LOCALE)
    .map((entry) => entry.name)
    .sort();
}

function recordFileChange(manifest, filePath) {
  const relativePath = path.relative(FRONTEND_ROOT, filePath).split(path.sep).join('/');
  if (Object.hasOwn(manifest.originalFiles, relativePath)) return;
  manifest.originalFiles[relativePath] = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}

function undoChanges() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.warn('No i18n service manifest found.');
    return;
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  for (const [relativePath, originalContent] of Object.entries(manifest.originalFiles ?? {})) {
    const absolutePath = path.join(FRONTEND_ROOT, relativePath);
    if (originalContent === null) fs.rmSync(absolutePath, { force: true });
    else {
      fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
      fs.writeFileSync(absolutePath, originalContent, 'utf8');
    }
  }
  fs.rmSync(MANIFEST_PATH, { force: true });
  console.warn(`Reverted ${Object.keys(manifest.originalFiles ?? {}).length} i18n file(s).`);
}

function main() {
  const { command, flags, locales } = parseArguments(process.argv.slice(2));

  if (command === 'undo') {
    undoChanges();
    return;
  }

  if (command === 'replace') {
    const localeNames = discoverLocales(locales);
    const manifest = { originalFiles: {} };
    const result = replaceExactValues(
      String(flags.get('search') ?? ''),
      String(flags.get('replace') ?? flags.get('replacement') ?? ''),
      localeNames,
      manifest,
    );
    if (Object.keys(manifest.originalFiles).length > 0) {
      fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, JSON_INDENT)}\n`, 'utf8');
    }
    console.warn(`Replaced ${result.changedValues} value(s) in ${result.changedFiles} file(s).`);
    return;
  }

  const sourceLocaleDirectory = path.join(I18N_ROOT, SOURCE_LOCALE);
  if (!fs.existsSync(sourceLocaleDirectory))
    throw new Error(`Missing source locale directory: ${sourceLocaleDirectory}`);

  const sourceFiles = collectJsonFiles(sourceLocaleDirectory);
  const localeNames = discoverLocales(locales);
  if (localeNames.length === 0) {
    console.warn('No locales found to sync.');
    return;
  }

  const manifest = { originalFiles: {} };
  for (const localeName of localeNames) {
    const stats = syncLocale(localeName, sourceLocaleDirectory, sourceFiles, manifest);
    console.warn(`${localeName}: created ${stats.created}, updated ${stats.updated}, removed ${stats.removed}`);
  }

  if (Object.keys(manifest.originalFiles).length > 0) {
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, JSON_INDENT)}\n`, 'utf8');
  }
}

main();
