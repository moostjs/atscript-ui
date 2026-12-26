import { ONLINE } from "../../online";
import { rolesTable, usersTable } from "../db";
import { DEMO_PASSWORD, seedRoles, seedUsers } from "../seed";

/** The first users of the seed: the ones the sign-in page names. */
const NAMES = ["admin", "manager", "viewer"];

/**
 * Online every visitor can be the admin, and change or remove the accounts all others sign in
 * with. So signing in with the password of the demo gives such an account and its role back.
 */
export async function restoreDemoAccount(username: string, password: string): Promise<void> {
  const index = ONLINE && password === DEMO_PASSWORD ? NAMES.indexOf(username) : -1;
  if (index < 0) return;
  const id = index + 1;
  const user = (await seedUsers())[index]!;
  const role = { id: user.roleId, ...seedRoles()[user.roleId - 1]! } as Parameters<
    typeof rolesTable.insertOne
  >[0] & { id: number };
  if (await rolesTable.findOne({ filter: { id: role.id } })) await rolesTable.updateOne(role);
  else await rolesTable.insertOne(role);

  const taken = await usersTable.findOne({ filter: { username } });
  const { roleId, status, mfaEnabled, password: hash, salt } = user;
  if (taken) {
    await usersTable.updateOne({
      id: taken.id,
      roleId,
      status,
      mfaEnabled,
      password: hash,
      salt,
    } as Parameters<typeof usersTable.updateOne>[0]);
    return;
  }
  const row = { id, ...user } as Parameters<typeof usersTable.insertOne>[0];
  if (await usersTable.findOne({ filter: { id } })) await usersTable.updateOne(row as never);
  else await usersTable.insertOne(row);
}
