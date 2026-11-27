import path from 'node:path';
import {
  debug,
  Err,
  Ok,
  type PresetConfig,
  type PresetReference,
  type Result,
} from '../../core/index.js';
import { getBuiltinPreset, isBuiltinPreset } from '../presets/index.js';

export type PresetFileReader = (filePath: string) => Promise<string>;

export async function loadPreset(
  reference: PresetReference,
  configDir: string,
  readPresetFile?: PresetFileReader
): Promise<Result<PresetConfig>> {
  debug('loader', `Loading preset: ${reference}`);

  if (isBuiltinPreset(reference)) {
    const preset = getBuiltinPreset(reference);
    if (preset) {
      debug('loader', `Loaded built-in preset: ${reference}`);
      return Ok(preset);
    }
    return Err(new Error(`Built-in preset not found: ${reference}`));
  }

  if (!readPresetFile) {
    return Err(
      new Error(
        `Failed to load file-based preset "${reference}": no PresetFileReader was provided.`
      )
    );
  }

  try {
    const presetPath = path.resolve(configDir, reference);
    debug('loader', `Loading preset from file: ${presetPath}`);
    const content = await readPresetFile(presetPath);
    const preset = JSON.parse(content) as PresetConfig;
    debug('loader', `Loaded file-based preset: ${reference}`);
    return Ok(preset);
  } catch (error) {
    return Err(
      new Error(
        `Failed to load preset "${reference}": ${(error as Error).message}`
      )
    );
  }
}

export async function resolveExtendsChain(
  extendsValue: string | ReadonlyArray<string> | undefined,
  configDir: string,
  inheritancePath: ReadonlyArray<string> = [],
  readPresetFile?: PresetFileReader
): Promise<Result<ReadonlyArray<PresetConfig>>> {
  if (!extendsValue) return Ok([]);

  const references = Array.isArray(extendsValue)
    ? extendsValue
    : [extendsValue];
  const presets: PresetConfig[] = [];

  for (const reference of references) {
    if (inheritancePath.includes(reference)) {
      const chain = [...inheritancePath, reference].join(' -> ');
      return Err(new Error(`Circular extends detected: ${chain}`));
    }

    const presetResult = await loadPreset(reference, configDir, readPresetFile);
    if (!presetResult.ok) return presetResult;

    const preset = presetResult.data;

    if (preset.extends) {
      const chainResult = await resolveExtendsChain(
        preset.extends,
        configDir,
        [...inheritancePath, reference],
        readPresetFile
      );
      if (!chainResult.ok) return chainResult;
      presets.push(...chainResult.data);
    }

    presets.push(preset);
  }

  return Ok(presets);
}
