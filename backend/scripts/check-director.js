const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

async function check() {
  const user = await prisma.user.findFirst({ where: { email: 'director@enterprenexsolution.com' } });
  console.log('USER:', user ? { id: user.id, email: user.email, role: user.role } : 'NOT FOUND');
  if (user) {
    const isArgon = user.password.startsWith('$argon2');
    console.log('Hash type:', isArgon ? 'Argon2id' : 'bcrypt');
    const candidate = process.env.DIRECTOR_CHECK_PASSWORD;
    if (candidate) {
      console.log('Matches configured password?:', isArgon ? await argon2.verify(user.password, candidate).catch(()=>false) : await bcrypt.compare(candidate, user.password));
    }
  }
  await prisma.$disconnect();
}
check().catch(console.error);
