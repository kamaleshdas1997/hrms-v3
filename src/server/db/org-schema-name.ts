import { randomInt } from "node:crypto";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Random, so renaming an org never touches the database. */
export function newOrgSchemaName() {
  let id = "";
  for (let i = 0; i < 12; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  return `org_${id}`;
}

/** Schema names go into SQL as identifiers, so nothing else is ever accepted. */
export function assertOrgSchemaName(name: string) {
  if (!/^org_[a-z0-9]{8,32}$/.test(name)) throw new Error("Invalid org schema name");
}
