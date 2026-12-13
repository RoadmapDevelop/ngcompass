import type { Program } from 'oxc-parser';
import type { ExtractedTemplate } from '../models/index.js';
import { walkProgram } from '../visitor.js';

type AstNode = {
  type?: string;
  [key: string]: unknown;
};

const EMPTY: ExtractedTemplate = { content: '', startOffset: 0 };

const findPropertyValue = (
  properties: ReadonlyArray<AstNode>,
  keyName: string
): AstNode | null => {
  if (!Array.isArray(properties)) return null;
  for (const prop of properties) {
    const key = prop?.key as AstNode | undefined;
    const value = prop?.value as AstNode | undefined;
    if (!key || !value) continue;
    const name = key.name ?? key.value;
    if (name === keyName) return value;
  }
  return null;
};

const getNodeStartOffset = (node: AstNode | undefined): number => {
  if (!node) return 0;
  const span = node.span as { start?: number } | undefined;
  return (node.start as number | undefined) ?? span?.start ?? 0;
};

const extractTemplateLiteral = (node: AstNode): ExtractedTemplate => {
  const quasis = (node.quasis as ReadonlyArray<AstNode> | undefined) ?? [];
  const content = quasis
    .map((q) => (q.value as { raw?: string } | undefined)?.raw ?? '')
    .join('');
  return {
    content,
    startOffset: getNodeStartOffset(quasis[0]) + 1,
  };
};

const extractStringValueWithOffset = (node: AstNode): ExtractedTemplate => {
  if (!node) return EMPTY;

  if (node.type === 'StringLiteral' || node.type === 'Literal') {
    return {
      content: (node.value as string | undefined) ?? '',
      startOffset: getNodeStartOffset(node) + 1,
    };
  }

  if (node.type === 'TemplateLiteral') {
    return extractTemplateLiteral(node);
  }

  return EMPTY;
};

const getComponentDecoratorMetadata = (decorator: AstNode): AstNode | null => {
  const call = decorator?.expression as AstNode | undefined;
  if (!call || call.type !== 'CallExpression') return null;

  const callee = call.callee as AstNode | undefined;
  if (callee?.type !== 'Identifier' || callee.name !== 'Component') return null;

  const args = call.arguments as ReadonlyArray<AstNode> | undefined;
  const objectArg = args?.[0];
  return objectArg?.type === 'ObjectExpression' ? objectArg : null;
};

const tryExtractFromClass = (classNode: AstNode): ExtractedTemplate | null => {
  const decorators = classNode.decorators as ReadonlyArray<AstNode> | undefined;
  if (!decorators) return null;

  for (const decorator of decorators) {
    const metadata = getComponentDecoratorMetadata(decorator);
    if (!metadata) continue;
    const templateValue = findPropertyValue(
      metadata.properties as ReadonlyArray<AstNode>,
      'template'
    );
    if (templateValue) return extractStringValueWithOffset(templateValue);
  }
  return null;
};

export const extractTemplateFromProgram = (
  program: Program
): ExtractedTemplate => {
  let result: ExtractedTemplate = EMPTY;

  walkProgram(program, (rawNode) => {
    const node = rawNode as AstNode;

    if (result.content) return false;

    if (node.type !== 'ClassDeclaration' || !Array.isArray(node.decorators))
      return;

    const extracted = tryExtractFromClass(node);
    if (extracted) {
      result = extracted;
      return false;
    }
  });

  return result;
};
