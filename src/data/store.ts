import {
  defaults,
  type Prefs,
  type Snapshot,
  type Session,
} from "../services/model";
import { chronological, type Attempt } from "../domain/learning";
export interface Change {
  clear?: boolean;
  attempts?: Attempt[];
  sessions?: Session[];
  prefs?: Prefs;
}
const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((ok, fail) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
export class Store {
  private connection?: Promise<IDBDatabase>;
  constructor(private name = "fluency-learning") {}
  private open() {
    if (!this.connection)
      this.connection = new Promise<IDBDatabase>((ok, fail) => {
        const req = indexedDB.open(this.name, 1);
        req.onupgradeneeded = () => {
          for (const n of ["attempts", "sessions"])
            req.result.createObjectStore(n, { keyPath: "id" });
          req.result.createObjectStore("meta");
        };
        req.onsuccess = () => {
          req.result.onversionchange = () => {
            req.result.close();
            this.connection = undefined;
          };
          ok(req.result);
        };
        req.onerror = () => {
          this.connection = undefined;
          fail(req.error);
        };
      });
    return this.connection;
  }
  async read(): Promise<Snapshot> {
    const db = await this.open(),
      tx = db.transaction(["attempts", "sessions", "meta"]);
    const [attempts, sessions, prefs, rev] = await Promise.all([
      request<Attempt[]>(tx.objectStore("attempts").getAll()),
      request<Session[]>(tx.objectStore("sessions").getAll()),
      request<Prefs | undefined>(tx.objectStore("meta").get("prefs")),
      request<number | undefined>(tx.objectStore("meta").get("revision")),
    ]);
    return {
      attempts: attempts.sort(chronological),
      sessions: sessions.sort((a, b) => a.start - b.start),
      prefs: prefs ?? { ...defaults },
      revision: rev ?? 0,
    };
  }
  async commit(revision: number, change: Change) {
    const db = await this.open();
    await new Promise<void>((ok, fail) => {
      const tx = db.transaction(["attempts", "sessions", "meta"], "readwrite");
      const meta = tx.objectStore("meta"),
        attempts = tx.objectStore("attempts"),
        sessions = tx.objectStore("sessions");
      let cause: unknown;
      tx.oncomplete = () => ok();
      tx.onabort = () =>
        fail(cause ?? tx.error ?? Error("Storage transaction interrupted."));
      const read = meta.get("revision");
      read.onsuccess = () => {
        try {
          if ((read.result ?? 0) !== revision)
            throw Error("Practice changed in another tab. Please try again.");
          if (change.clear) {
            attempts.clear();
            sessions.clear();
          }
          for (const a of change.attempts ?? []) attempts.add(a);
          for (const s of change.sessions ?? []) sessions.put(s);
          if (change.prefs) meta.put(change.prefs, "prefs");
          meta.put(revision + 1, "revision");
        } catch (e) {
          cause = e;
          tx.abort();
        }
      };
    });
    if (change.prefs) {
      try {
        localStorage.setItem(
          "fluency.preferences",
          JSON.stringify(change.prefs),
        );
      } catch {
        /* IndexedDB retains canonical preferences. */
      }
    }
  }
}
