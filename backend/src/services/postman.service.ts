import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { logger } from "../config/logger";

export interface PostmanRequest {
  name: string;
  method: string;
  endpoint: string;
  tests: string[]; // names of the pm.test() checks
}

export interface PostmanFolder {
  name: string;
  requests: PostmanRequest[];
}

interface PostmanItem {
  name: string;
  item?: PostmanItem[];
  request?: { method?: string; url?: string | { raw?: string } };
  event?: { listen: string; script?: { exec?: string[] } }[];
}

const TEST_NAME = /pm\.test\(\s*(['"`])(.*?)\1/g;

function toRequest(item: PostmanItem): PostmanRequest {
  const url = item.request?.url;
  const raw = (typeof url === "string" ? url : url?.raw) ?? "";
  const script = (item.event ?? [])
    .filter((e) => e.listen === "test")
    .flatMap((e) => e.script?.exec ?? [])
    .join("\n");
  return {
    name: item.name,
    method: item.request?.method ?? "GET",
    endpoint: raw.replace("{{baseUrl}}", ""),
    tests: [...script.matchAll(TEST_NAME)].map((m) => m[2]),
  };
}

/** Reads the Postman file so the app shows and runs the tests that really exist. */
export const postmanService = {
  /** Top-level folders in the Postman file, with their requests. */
  listFolders(): PostmanFolder[] {
    const file = path.resolve(env.POSTMAN_COLLECTION_PATH);
    if (!fs.existsSync(file)) {
      logger.warn(`Postman collection not found at ${file}`);
      return [];
    }
    const { item } = JSON.parse(fs.readFileSync(file, "utf-8")) as { item: PostmanItem[] };
    return item
      .filter((folder) => folder.item)
      .map((folder) => ({
        name: folder.name,
        requests: folder.item!.filter((i) => i.request).map(toRequest),
      }));
  },

  /** Look up folders by name, reporting any that are not in the file. */
  resolve(names: string[]): { folders: PostmanFolder[]; missing: string[] } {
    const all = this.listFolders();
    return {
      folders: all.filter((f) => names.includes(f.name)),
      missing: names.filter((n) => !all.some((f) => f.name === n)),
    };
  },
};
