import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { defineExporter, type PrivacyConfig } from '#core/api/privacy/index.ts';
import { UserId } from '#core/shared/ids.ts';
import { customers, files } from './db/schema.ts';

// Spec privacy, part B: what the template puts in GET /api/me/export next to app.export_me(). An exporter filters
// explicitly on userId, not only via RLS (ADR 0051 point 10). Only metadata, not the content (OV-2).
const bestand = z
  .object({
    naam: z.string(),
    type: z.string(),
    grootte: z.number().int(),
    status: z.string(),
    aangemaakt: z.string(),
  })
  .strict();

export const filesExporter = defineExporter({
  name: 'bestanden',
  output: z.array(bestand),
  run: (tx, userId) =>
    tx
      .select({
        naam: files.filename,
        type: files.contentType,
        grootte: files.sizeBytes,
        status: files.status,
        aangemaakt: sql<string>`to_json(${files.createdAt}) #>> '{}'`,
      })
      .from(files)
      .where(eq(files.ownerId, UserId.parse(userId)))
      .orderBy(asc(files.createdAt), asc(files.id)),
});

// Customers (spec docs/specs/customers.md): each own customer, oldest first.
const klant = z
  .object({ naam: z.string(), email: z.string().nullable(), notitie: z.string().nullable(), aangemaakt: z.string() })
  .strict();

export const customersExporter = defineExporter({
  name: 'klanten',
  output: z.array(klant),
  run: (tx, userId) =>
    tx
      .select({
        naam: customers.name,
        email: customers.email,
        notitie: customers.note,
        aangemaakt: sql<string>`to_json(${customers.createdAt}) #>> '{}'`,
      })
      .from(customers)
      .where(eq(customers.ownerId, UserId.parse(userId)))
      .orderBy(asc(customers.createdAt), asc(customers.id)),
});

// No eraser: every table has a foreign key with cascade to better_auth."user".
export const privacy: PrivacyConfig = { exporters: [filesExporter, customersExporter], erasers: [] };
