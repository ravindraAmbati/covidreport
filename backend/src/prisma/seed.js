const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Only Telangana is active — all others are archived
const statesData = [
  {
    code: 'TS',
    name: 'Telangana',
    isActive: true,
    districts: [
      { code: 'TS-ADL', name: 'Adilabad' },           // 1
      { code: 'TS-BDR', name: 'Badradri' },            // 2
      { code: 'TS-HYD', name: 'GHMC(Hyderabad)' },    // 3
      { code: 'TS-JGT', name: 'Jagtial' },             // 4
      { code: 'TS-JNS', name: 'Jangaon' },             // 5
      { code: 'TS-JSK', name: 'Jayashankar' },         // 6
      { code: 'TS-JGL', name: 'Jogulamba' },           // 7
      { code: 'TS-KMR', name: 'Kamareddy' },           // 8
      { code: 'TS-KRM', name: 'Karimnagar' },          // 9
      { code: 'TS-KHM', name: 'Khammam' },             // 10
      { code: 'TS-KBM', name: 'Komaram Bheem' },       // 11
      { code: 'TS-MHB', name: 'Mahabubnagar' },        // 12
      { code: 'TS-MHJ', name: 'Mahabubabad' },         // 13
      { code: 'TS-MNC', name: 'Mancherial' },          // 14
      { code: 'TS-MBD', name: 'Medak' },               // 15
      { code: 'TS-MED', name: 'Medchal' },             // 16
      { code: 'TS-MLG', name: 'Mulugu' },              // 17
      { code: 'TS-NGB', name: 'Nagarkurnool' },        // 18
      { code: 'TS-NLG', name: 'Nalgonda' },            // 19
      { code: 'TS-NRY', name: 'Narayanpet' },          // 20
      { code: 'TS-NRM', name: 'Nirmal' },              // 21
      { code: 'TS-NZB', name: 'Nizamabad' },           // 22
      { code: 'TS-PDD', name: 'Peddapalli' },          // 23
      { code: 'TS-RJN', name: 'Rajanna' },             // 24
      { code: 'TS-RNG', name: 'Rangareddy' },          // 25
      { code: 'TS-SNG', name: 'Sangareddy' },          // 26
      { code: 'TS-SDD', name: 'Siddipet' },            // 27
      { code: 'TS-SRP', name: 'Suryapet' },            // 28
      { code: 'TS-VKB', name: 'Vikarabad' },           // 29
      { code: 'TS-WNP', name: 'Wanaparthy' },          // 30
      { code: 'TS-WRG', name: 'Warangal' },            // 31
      { code: 'TS-HNK', name: 'Hanumakonda' },         // 32
      { code: 'TS-YDG', name: 'Yadadri' },             // 33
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

    if (districts.length) {
      // For active states: delete all existing districts and re-insert clean list
      if (stateFields.isActive) {
        await prisma.district.deleteMany({ where: { stateId: state.id } });
        for (const district of districts) {
          await prisma.district.create({
            data: { stateId: state.id, code: district.code, name: district.name },
          });
        }
      } else {
        for (const district of districts) {
          await prisma.district.upsert({
            where: { stateId_code: { stateId: state.id, code: district.code } },
            update: { name: district.name },
            create: { stateId: state.id, code: district.code, name: district.name },
          });
        }
      }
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
