import "dotenv/config"
import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import bcrypt from "bcryptjs"

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

async function main() {
  const firm = await prisma.firm.upsert({
    where: { id: "firm_goel" },
    update: {},
    create: {
      id: "firm_goel",
      name: "Goel Consultants & Engineers",
      address: "MIG B-38, Ram Ganga Vihar-I, Kanth Road",
      city: "Moradabad",
      phone: "9897421301",
      email: "atultashu@gmail.com",
      valuer_name: "Atul Kumar",
      valuer_designation: "B.E. (Civil)",
      valuer_reg_no: "CAT-1-245-2002",
      ibbi_reg_no: "IBBI/RV/02/2019/10527",
      fiv_reg_no: "F.I.V.-14990",
    },
  })

  const passwordHash = await bcrypt.hash("admin123", 12)

  const admin = await prisma.user.upsert({
    where: { email: "atultashu@gmail.com" },
    update: {},
    create: {
      firm_id: firm.id,
      name: "Atul Kumar",
      email: "atultashu@gmail.com",
      password_hash: passwordHash,
      role: "admin",
      phone: "9897421301",
    },
  })

  console.log("Seeded firm:", firm.name)
  console.log("Seeded user:", admin.email, "/ password: admin123")
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
