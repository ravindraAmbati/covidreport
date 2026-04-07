const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Only Telangana is active — all others are archived
const statesData = [
  {
    code: 'TS',
    name: 'Telangana',
    isActive: true,
    districts: [
      { code: 'TS-HYD', name: 'Hyderabad' },
      { code: 'TS-RNG', name: 'Ranga Reddy' },
      { code: 'TS-MED', name: 'Medchal-Malkajgiri' },
      { code: 'TS-SNG', name: 'Sangareddy' },
      { code: 'TS-NLG', name: 'Nalgonda' },
      { code: 'TS-KHM', name: 'Khammam' },
      { code: 'TS-WRG', name: 'Warangal Urban' },
      { code: 'TS-WRR', name: 'Warangal Rural' },
      { code: 'TS-KRM', name: 'Karimnagar' },
      { code: 'TS-NZB', name: 'Nizamabad' },
      { code: 'TS-ADL', name: 'Adilabad' },
      { code: 'TS-MHB', name: 'Mahbubnagar' },
      { code: 'TS-YDG', name: 'Yadadri Bhuvanagiri' },
      { code: 'TS-SDD', name: 'Siddipet' },
      { code: 'TS-JGT', name: 'Jagitial' },
      { code: 'TS-RJN', name: 'Rajanna Sircilla' },
      { code: 'TS-PDD', name: 'Peddapalli' },
      { code: 'TS-MNC', name: 'Mancherial' },
      { code: 'TS-ASF', name: 'Asifabad' },
      { code: 'TS-NRY', name: 'Nirmal' },
      { code: 'TS-KMR', name: 'Kamareddy' },
      { code: 'TS-VKB', name: 'Vikarabad' },
      { code: 'TS-MBD', name: 'Medak' },
      { code: 'TS-HNK', name: 'Hanamkonda' },
      { code: 'TS-JNS', name: 'Jangaon' },
      { code: 'TS-MHJ', name: 'Mahabubabad' },
      { code: 'TS-BDR', name: 'Bhadradri Kothagudem' },
      { code: 'TS-SRP', name: 'Suryapet' },
      { code: 'TS-NGB', name: 'Nagarkurnool' },
      { code: 'TS-WNP', name: 'Wanaparthy' },
      { code: 'TS-GDV', name: 'Gadwal' },
      { code: 'TS-NRD', name: 'Narayanpet' },
      { code: 'TS-MHD', name: 'Mulugu' },
    ],
  },
  // Archived states — kept for historical data integrity
  { code: 'MH', name: 'Maharashtra', isActive: false, districts: [] },
  { code: 'KA', name: 'Karnataka', isActive: false, districts: [] },
  { code: 'TN', name: 'Tamil Nadu', isActive: false, districts: [] },
  { code: 'DL', name: 'Delhi', isActive: false, districts: [] },
  { code: 'GJ', name: 'Gujarat', isActive: false, districts: [] },
];

async function main() {
  console.log('Starting seed...');

  for (const stateData of statesData) {
    const { districts, ...stateFields } = stateData;

    const state = await prisma.state.upsert({
      where: { code: stateFields.code },
      update: { name: stateFields.name, isActive: stateFields.isActive },
      create: stateFields,
    });

    const status = state.isActive ? '✓ ACTIVE' : '✗ archived';
    console.log(`${status}  ${state.name} (${state.code})`);

    for (const district of districts) {
      await prisma.district.upsert({
        where: { stateId_code: { stateId: state.id, code: district.code } },
        update: { name: district.name },
        create: { stateId: state.id, code: district.code, name: district.name },
      });
    }

    if (districts.length) {
      console.log(`   -> Seeded ${districts.length} districts`);
    }
  }

  console.log('\nSeed completed. Only Telangana is active.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
