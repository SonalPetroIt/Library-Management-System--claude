import 'dotenv/config';
import { addYears, subYears, subDays } from 'date-fns';
import { PrismaClient, Role, BookStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { CONFIG_DEFAULTS, MEMBERSHIP_TYPE_DEFAULTS } from '../src/config/defaults';

const prisma = new PrismaClient();

async function nextCode(prefix: string) {
  const c = await prisma.counter.upsert({ where: { prefix }, create: { prefix, value: 1 }, update: { value: { increment: 1 } } });
  return `${prefix}-${String(c.value).padStart(5, '0')}`;
}

async function main() {
  console.log('Seeding LMS…');
  const hash = (p: string) => bcrypt.hash(p, 10);

  // 1. System config (idempotent)
  for (const c of CONFIG_DEFAULTS) {
    await prisma.systemConfig.upsert({
      where: { key: c.key },
      create: c,
      update: { valueType: c.valueType, description: c.description },
    });
  }

  // 2. Membership types
  for (const mt of MEMBERSHIP_TYPE_DEFAULTS) {
    await prisma.membershipType.upsert({
      where: { name: mt.name as never },
      create: mt as never,
      update: { borrowLimit: mt.borrowLimit, loanPeriodDays: mt.loanPeriodDays, maxRenewals: mt.maxRenewals, fineThreshold: mt.fineThreshold },
    });
  }
  const publicType = await prisma.membershipType.findUnique({ where: { name: 'PUBLIC' } });
  const facultyType = await prisma.membershipType.findUnique({ where: { name: 'FACULTY' } });

  // 3. Staff users
  await prisma.user.upsert({
    where: { email: 'admin@library.test' },
    create: { email: 'admin@library.test', fullName: 'System Administrator', passwordHash: await hash('Admin@12345'), role: Role.ADMIN },
    update: {},
  });
  await prisma.user.upsert({
    where: { email: 'librarian@library.test' },
    create: { email: 'librarian@library.test', fullName: 'Head Librarian', passwordHash: await hash('Librarian@12345'), role: Role.LIBRARIAN },
    update: {},
  });

  // 4. Demo member (user + member profile)
  const existingMember = await prisma.user.findUnique({ where: { email: 'member@library.test' } });
  if (!existingMember) {
    const user = await prisma.user.create({
      data: { email: 'member@library.test', fullName: 'Asha Verma', passwordHash: await hash('Member@12345'), role: Role.MEMBER },
    });
    await prisma.member.create({
      data: {
        code: await nextCode('MEM'), userId: user.id, fullName: 'Asha Verma', email: 'member@library.test',
        phone: '9876543210', address: '221B, MG Road, Bengaluru', membershipTypeId: publicType!.id,
        startDate: new Date(), endDate: addYears(new Date(), 1),
      },
    });

    const facultyUser = await prisma.user.create({
      data: { email: 'ravi.faculty@library.test', fullName: 'Dr. Ravi Kumar', passwordHash: await hash('Member@12345'), role: Role.MEMBER },
    });
    await prisma.member.create({
      data: {
        code: await nextCode('MEM'), userId: facultyUser.id, fullName: 'Dr. Ravi Kumar', email: 'ravi.faculty@library.test',
        phone: '9812345678', address: 'Faculty Housing, University Campus', membershipTypeId: facultyType!.id,
        startDate: new Date(), endDate: addYears(new Date(), 2),
      },
    });
  }

  // 5. Books (idempotent by ISBN) — includes an old book for auto-archive testing
  const books = [
    { isbn: '9780132350884', title: 'Clean Code', authors: 'Robert C. Martin', publisher: 'Prentice Hall', publicationYear: 2008, category: 'Technology', language: 'English', numberOfCopies: 4, shelfLocation: 'A-12-03', price: 650, acquisitionDate: subYears(new Date(), 2) },
    { isbn: '9780201616224', title: 'The Pragmatic Programmer', authors: 'Andrew Hunt, David Thomas', publisher: 'Addison-Wesley', publicationYear: 1999, category: 'Technology', language: 'English', numberOfCopies: 3, shelfLocation: 'A-12-04', price: 700, acquisitionDate: subYears(new Date(), 1) },
    { isbn: '9780061120084', title: 'To Kill a Mockingbird', authors: 'Harper Lee', publisher: 'Harper Perennial', publicationYear: 1960, category: 'Fiction', language: 'English', numberOfCopies: 5, shelfLocation: 'B-03-01', price: 350, acquisitionDate: subYears(new Date(), 3) },
    { isbn: '9788185300535', title: 'The Argumentative Indian', authors: 'Amartya Sen', publisher: 'Penguin', publicationYear: 2005, category: 'Non-fiction', language: 'English', numberOfCopies: 2, shelfLocation: 'C-01-07', price: 500, acquisitionDate: subYears(new Date(), 4) },
    { isbn: '9780140449136', title: 'The Histories', authors: 'Herodotus', publisher: 'Penguin Classics', publicationYear: 2003, category: 'History', language: 'English', numberOfCopies: 2, shelfLocation: 'D-05-02', price: 450, acquisitionDate: subYears(new Date(), 11) }, // > 10y → archive candidate
    { isbn: '9789353571528', title: 'Physics for Beginners', authors: 'S. Chand', publisher: 'S. Chand Publishing', publicationYear: 2019, category: 'Science', language: 'English', numberOfCopies: 6, shelfLocation: 'E-02-09', price: 300, acquisitionDate: subDays(new Date(), 60) },
  ];

  const admin = await prisma.user.findUnique({ where: { email: 'admin@library.test' } });
  for (const b of books) {
    const exists = await prisma.book.findFirst({ where: { isbn: b.isbn } });
    if (exists) continue;
    await prisma.book.create({
      data: { code: await nextCode('BK'), status: BookStatus.ACTIVE, availableCopies: b.numberOfCopies, addedById: admin!.id, ...b },
    });
  }

  console.log('Seed complete.\n  Admin:     admin@library.test / Admin@12345\n  Librarian: librarian@library.test / Librarian@12345\n  Member:    member@library.test / Member@12345');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
