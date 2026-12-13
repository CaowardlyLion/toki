import type { ThemeRegistration } from 'shiki';

export const TOKI_CODE_THEME: ThemeRegistration = {
  name: 'toki-light',
  type: 'light',
  colors: {
    'editor.background': '#f2eee6',
    'editor.foreground': '#1b1a17',
  },
  tokenColors: [
    {
      scope: [
        'comment',
        'punctuation.definition.comment',
        'string.comment',
      ],
      settings: {
        foreground: '#666a73',
        fontStyle: 'italic',
      },
    },
    {
      scope: [
        'meta.diff.range',
        'meta.diff.header',
        'meta.diff.index',
        'meta.separator.diff',
        'punctuation.definition.from-file.diff',
        'punctuation.definition.to-file.diff',
      ],
      settings: {
        foreground: '#666a73',
      },
    },
    {
      scope: [
        'string',
        'string punctuation.section.embedded source',
        'punctuation.definition.string.begin',
        'punctuation.definition.string.end',
      ],
      settings: {
        foreground: '#6a55c2',
      },
    },
    {
      scope: [
        'constant',
        'entity.name.constant',
        'variable.other.constant',
        'constant.language',
        'variable.other.readwrite',
        'support.variable',
        'support.class',
        'support.type',
        'entity.name.type',
        'entity.name.class',
        'entity.name.namespace',
        'variable.other.class',
        'keyword.operator.new',
        'keyword.operator.typeof',
        'keyword.operator.instanceof',
        'keyword.operator.in',
        'keyword.operator.of',
        'keyword.operator.optional',
        'support.type.property-name',
        'entity.name.tag',
        'entity.other.attribute-name',
        'markup.inline.raw',
        'markup.fenced_code',
        'markup.underline.link',
      ],
      settings: {
        foreground: '#005293',
      },
    },
    {
      scope: ['constant.numeric'],
      settings: {
        foreground: '#92156a',
      },
    },
    {
      scope: [
        'keyword',
        'storage',
        'storage.type',
        'storage.modifier',
        'keyword.operator.comparison',
        'keyword.operator.relational',
        'keyword.operator.logical',
        'entity.name.package.go',
        'markup.deleted',
        'punctuation.definition.deleted',
      ],
      settings: {
        foreground: '#a30034',
      },
    },
    {
      scope: ['markup.heading', 'entity.name.section'],
      settings: {
        foreground: '#a30034',
        fontStyle: 'bold',
      },
    },
    {
      scope: [
        'entity.name.function',
        'meta.require',
        'support.function',
        'variable.function',
        'variable.parameter',
        'variable.other.normal.shell',
        'punctuation.definition.variable',
      ],
      settings: {
        foreground: '#b83e00',
      },
    },
    {
      scope: [
        'support.variable.property',
        'variable.other.property',
        'meta.definition.property',
        'variable.graphql',
      ],
      settings: {
        foreground: '#5a42b3',
      },
    },
    {
      scope: ['markup.inserted', 'punctuation.definition.inserted'],
      settings: {
        foreground: '#1a6b32',
      },
    },
    {
      scope: ['markup.italic'],
      settings: {
        fontStyle: 'italic',
      },
    },
    {
      scope: ['markup.bold'],
      settings: {
        fontStyle: 'bold',
      },
    },
  ],
};
