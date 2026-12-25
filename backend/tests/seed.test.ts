import { prisma } from "../src/prisma/client";
import { seedDatabase } from "../src/seed";

describe("Seeding", () => {
  // The container seeds on every start, so this is what protects real data.
  it("leaves a database that already has data alone", async () => {
    const mine = await prisma.collection.create({ data: { name: "My own collection" } });
    const before = await Promise.all([prisma.user.count(), prisma.execution.count()]);

    await seedDatabase();

    expect(await prisma.collection.findUnique({ where: { id: mine.id } })).not.toBeNull();
    expect(await Promise.all([prisma.user.count(), prisma.execution.count()])).toEqual(before);
    await prisma.collection.delete({ where: { id: mine.id } });
  });
});
