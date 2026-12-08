/**
 * Seed: loads the built-in catalog (src/data/catalog.ts) and the default settings.
 * Run with `yarn db:seed` (also runs after `prisma migrate reset`).
 *
 * Safe to run again: it only ADDS what is missing (services, plans, checklist fields,
 * settings row). It never overwrites prices or texts already in the database, so
 * edits made later (admin) are kept.
 */
import { existsSync } from 'node:fs';
import { createDb } from '../src/lib/db';
import { CATALOG } from '../src/data/catalog';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (backend/.env)');

const db = createDb(url);
const added = { services: 0, plans: 0, fields: 0 };

try {
  await db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  for (const [i, s] of CATALOG.entries()) {
    let service = await db.service.findUnique({ where: { slug: s.slug } });
    if (!service) {
      service = await db.service.create({
        data: {
          slug: s.slug,
          name: s.name,
          brand: s.brand,
          category: s.category,
          descriptionFr: s.description.fr,
          descriptionEn: s.description.en,
          featured: s.featured,
          active: s.active,
          sortOrder: i * 10,
        },
      });
      added.services++;
    }

    for (const [j, p] of s.plans.entries()) {
      if (await db.plan.findUnique({ where: { id: p.id } })) continue;
      await db.plan.create({
        data: {
          id: p.id,
          serviceId: service.id,
          name: p.name,
          period: p.period,
          costUsd: p.costUsd,
          marginPct: p.marginPct ?? null,
          minProfitBif: p.minProfitBif ?? null,
          sortOrder: j * 10,
        },
      });
      added.plans++;
    }

    for (const [k, f] of s.fields.entries()) {
      const exists = await db.checklistField.findUnique({ where: { serviceId_key: { serviceId: service.id, key: f.key } } });
      if (exists) continue;
      await db.checklistField.create({
        data: {
          serviceId: service.id,
          key: f.key,
          labelFr: f.label.fr,
          labelEn: f.label.en,
          type: f.type,
          required: f.required,
          helpFr: f.help?.fr ?? null,
          helpEn: f.help?.en ?? null,
          sortOrder: k * 10,
        },
      });
      added.fields++;
    }
  }

  console.log(`Seed done: +${added.services} services, +${added.plans} plans, +${added.fields} checklist fields.`);
} finally {
  await db.$disconnect();
}
