import type { Prisma, UserApi } from "@prisma/client";
import { prisma } from "../prisma/client";

/** Data-access for the UserApi model. Every read and delete is limited to the owner. */
export const userApiRepository = {
  findMany(userId: string): Promise<UserApi[]> {
    return prisma.userApi.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
  },

  find(id: string, userId: string): Promise<UserApi | null> {
    return prisma.userApi.findFirst({ where: { id, userId } });
  },

  count(userId: string): Promise<number> {
    return prisma.userApi.count({ where: { userId } });
  },

  create(data: Prisma.UserApiUncheckedCreateInput): Promise<UserApi> {
    return prisma.userApi.create({ data });
  },

  saveRun(id: string, lastRun: Prisma.InputJsonValue): Promise<UserApi> {
    return prisma.userApi.update({ where: { id }, data: { lastRun } });
  },

  async delete(id: string, userId: string): Promise<boolean> {
    const { count } = await prisma.userApi.deleteMany({ where: { id, userId } });
    return count > 0;
  },
};
