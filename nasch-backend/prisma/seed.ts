/**
 * Bootstraps a clean environment, and only that (Xecom's rule): reference data
 * (Bangladesh, its divisions, districts and upazilas), the permission-preset
 * roles, and ONE owner account. No products — those are
 * the shop's content (the seven product families, their attributes and categories
 * are the brand's structure and are seeded, idempotently), and a seed that invents them leaves someone deleting fake
 * products from a live catalogue (`seed:dev` is for development catalogues).
 *
 * Every write is an upsert, so re-running is safe. The owner is created only if
 * no owner exists; credentials come from the environment, never the repo:
 *   SEED_OWNER_EMAIL, SEED_OWNER_PASSWORD, SEED_OWNER_NAME (optional), SEED_OWNER_PHONE (optional)
 */
import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserRole, AccountStatus } from '../src/generated/prisma';
import { BANGLADESH } from '../src/common/reference-data';
import { PRESET_ROLES } from '../src/main/team/permissions';
import { normaliseBdPhone } from '../src/common/bd-phone';
import { seedCatalogueStructure } from './seed-catalogue';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL! }),
});

async function seedLocations() {
  const country = await prisma.country.upsert({
    where: { code: BANGLADESH.code },
    update: {},
    create: { name: BANGLADESH.name, code: BANGLADESH.code },
  });
  let thanas = 0;
  for (const division of BANGLADESH.divisions) {
    const d = await prisma.division.upsert({
      where: { countryId_name: { countryId: country.id, name: division.name } },
      update: {},
      create: { name: division.name, countryId: country.id },
    });
    for (const district of division.districts) {
      const dist = await prisma.district.upsert({
        where: { divisionId_name: { divisionId: d.id, name: district.name } },
        update: {},
        create: { name: district.name, divisionId: d.id },
      });
      await prisma.thana.createMany({
        data: district.thanas.map((name) => ({ name, districtId: dist.id })),
        skipDuplicates: true,
      });
      thanas += district.thanas.length;
    }
  }
  console.log(`locations: ${BANGLADESH.divisions.length} divisions, ${thanas} thanas`);
}

async function seedRoles() {
  for (const role of PRESET_ROLES) {
    // Created once, then the shop's own: never overwrite an edited preset.
    await prisma.teamRole.upsert({
      where: { name: role.name },
      update: {},
      create: { name: role.name, description: role.description, permissions: [...role.permissions], isSystem: true },
    });
  }
  console.log(`roles: ${PRESET_ROLES.length} presets`);
}

async function seedOwner() {
  if (await prisma.user.findFirst({ where: { role: UserRole.OWNER } })) {
    console.log('owner: already exists, left alone');
    return;
  }
  const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD;
  if (!email || !password) {
    console.log('owner: SEED_OWNER_EMAIL / SEED_OWNER_PASSWORD not set, skipped');
    return;
  }
  if (password.length < 10) throw new Error('SEED_OWNER_PASSWORD must be at least 10 characters');
  const phone = process.env.SEED_OWNER_PHONE ? normaliseBdPhone(process.env.SEED_OWNER_PHONE) : null;
  await prisma.user.create({
    data: {
      email,
      phone,
      fullName: process.env.SEED_OWNER_NAME?.trim() || 'NASCH Owner',
      passwordHash: await bcrypt.hash(password, Number(process.env.BCRYPT_SALT_ROUNDS ?? 12)),
      role: UserRole.OWNER,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`owner: created ${email}`);
}

async function main() {
  await seedLocations();
  await seedRoles();
  await seedCatalogueStructure(prisma);
  await seedOwner();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
