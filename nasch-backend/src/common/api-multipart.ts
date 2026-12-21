import { Type, applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';
// From the package root, not `@nestjs/swagger/dist/...`. The deep path
// resolved when this was written and stopped resolving one patch update
// later, when the package added an `exports` map that exposes only `.`
// and `./plugin`. Reaching into a dependency's `dist/` is a bet on its
// internal layout; this type is re-exported from the entry point.
import type { SchemaObject } from '@nestjs/swagger';

interface FileField {
  name: string;
  /** An array of files rather than one. */
  multiple?: boolean;
  description?: string;
}

/**
 * Document an endpoint that takes a JSON payload **as a string** beside its
 * files.
 *
 * These endpoints are multipart, and the DTO arrives JSON-encoded inside a
 * `text` part rather than as a body of its own. Swagger could not work that out
 * — nine of the most important write endpoints in the API (create and update
 * brand, category and product; register admin, staff and a profile picture)
 * were published with **no request body at all**, which is a worse lie than
 * having no documentation: a reader would conclude they take nothing.
 *
 * So the shape is declared by hand. `text` is honestly typed as a string,
 * because that is what the endpoint accepts, and the DTO it must contain is
 * pulled into the document via `@ApiExtraModels` so a reader can go and look at
 * the fields. Nothing here pretends the endpoint takes a JSON object directly.
 */
export function ApiJsonAndFiles(
  dto: Type<unknown>,
  files: FileField[],
): MethodDecorator {
  const properties: Record<string, SchemaObject> = {
    text: {
      type: 'string',
      description: `JSON-encoded **${dto.name}** — see the schema below. Sent as a form field, not as the request body.`,
      example: '{"name":"Nike","slug":"nike"}',
    },
  };

  for (const file of files) {
    properties[file.name] = file.multiple
      ? {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description: file.description,
        }
      : { type: 'string', format: 'binary', description: file.description };
  }

  return applyDecorators(
    ApiConsumes('multipart/form-data'),
    ApiExtraModels(dto),
    ApiBody({
      description: `Multipart. The payload goes in \`text\` as JSON; see [${dto.name}](#model-${dto.name}) (\`${getSchemaPath(dto)}\`).`,
      schema: { type: 'object', properties, required: ['text'] },
    }),
  );
}

/**
 * Document an endpoint that takes **only** files: no `text` part, because
 * there is no DTO beside them (the store logo and favicon). The same
 * reasoning as `ApiJsonAndFiles`: without it, the route publishes as taking
 * no body at all.
 */
export function ApiFilesOnly(files: FileField[]): MethodDecorator {
  const properties: Record<string, SchemaObject> = {};
  for (const file of files) {
    properties[file.name] = file.multiple
      ? {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description: file.description,
        }
      : { type: 'string', format: 'binary', description: file.description };
  }

  return applyDecorators(
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        properties,
        required: files.map((file) => file.name),
      },
    }),
  );
}

/** The single-image upload shared by brand, category, admin, staff and profile. */
export const IMAGE_FILE: FileField[] = [
  {
    name: 'file',
    description: 'Image. JPEG, PNG, WebP, GIF or AVIF, up to 5 MB.',
  },
];

/** The product form: images, an optional clip and an optional manual. */
export const PRODUCT_FILES: FileField[] = [
  {
    name: 'images',
    multiple: true,
    description:
      'Up to 10 images, 5 MB each. The first becomes the featured image.',
  },
  { name: 'videoUrl', description: 'One video, up to 25 MB.' },
  { name: 'manualUrl', description: 'One PDF manual, up to 10 MB.' },
];
