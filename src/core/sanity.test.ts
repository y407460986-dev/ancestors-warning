import { describe, expect, it } from 'vitest';
import { MODULE_NAME as graphModule } from './graph';
import { MODULE_NAME as glossaryModule } from './glossary';
import { MODULE_NAME as rulesModule } from './rules';
import { MODULE_NAME as certificateModule } from './certificate';

describe('tooling sanity', () => {
  it('runs a plain unit test and resolves the core placeholder modules', () => {
    expect([graphModule, glossaryModule, rulesModule, certificateModule]).toEqual([
      'core/graph',
      'core/glossary',
      'core/rules',
      'core/certificate',
    ]);
  });
});
