import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
test("two personal workspaces, anonymous access, history and stale writes", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role authenticated;create role anon;create role service_role bypassrls;create schema auth;create schema storage;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
 grant usage on schema auth to authenticated;
 create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`);
    await db.exec(readFileSync("supabase/migrations/001_personal.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/002_planner.sql", "utf8"));
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    await db.exec(
      `insert into auth.users values('${a}'),('${b}');insert into workspaces(id) select id from auth.users;set role authenticated;set app.uid='${a}'`,
    );
    await db.query("insert into planners(workspace,data) values($1,'{}')", [a]);
    await expect(db.exec("update planners set revision=1")).rejects.toThrow();
    await db.exec("update planners set revision=2");
    await db.exec(`set app.uid='${b}'`);
    expect((await db.query("select * from planners")).rows).toHaveLength(0);
    await expect(
      db.query("insert into planners(workspace,data) values($1,'{}')", [a]),
    ).rejects.toThrow();
    await db.exec(`set app.uid='${a}'`);
    const quota = () => db.query("select consume($1,'preview',1) as ok", [a]);
    await expect(quota()).rejects.toThrow();
    await db.exec("reset role;set role service_role");
    expect((await quota()).rows).toEqual([{ ok: true }]);
    expect((await quota()).rows).toEqual([{ ok: false }]);
    await db.exec("reset role;set role authenticated");
    const add = async (kind: string, parent?: string, user = a) =>
      (
        await db.query<{ id: string }>(
          "insert into projects(kind,parent,name,workspace) values($1,$2,'Test',$3) returning id",
          [kind, parent ?? null, user],
        )
      ).rows[0].id;
    const client = await add("client"),
      campaign = await add("campaign", client),
      brief = await add("brief", campaign);
    const update = () =>
      db.query(
        "update projects set name='Updated' where id=$1 and revision=1 returning id",
        [brief],
      );
    expect((await update()).rows).toHaveLength(1);
    expect((await update()).rows).toHaveLength(0);
    expect((await db.query("select * from brief_versions")).rows).toHaveLength(
      2,
    );
    await db.exec(
      `reset role; insert into recordings(workspace,brief,note) values('${a}','${brief}','n');set role authenticated;set app.uid='${b}'`,
    );
    await add("client", undefined, b);
    for (const table of ["brief_versions", "recordings"])
      expect((await db.query("select * from " + table)).rows).toHaveLength(0);
    expect((await db.query("select * from projects")).rows).toHaveLength(1);
    expect(
      (
        await db.query(
          "update projects set payload='{}' where id=$1 returning id",
          [brief],
        )
      ).rows,
    ).toHaveLength(0);
    await expect(add("brief", campaign, b)).rejects.toThrow();
    await expect(add("client")).rejects.toThrow();
    await expect(
      db.exec(
        `insert into workspace_members(workspace,member) values('${a}','${b}')`,
      ),
    ).rejects.toThrow();
    await db.exec("reset role; set role anon");
    await expect(db.exec("select * from projects")).rejects.toThrow();
    await db.exec(`reset role;delete from projects where id='${client}'`);
    expect((await db.query("select * from cleanup")).rows).toHaveLength(1);
  } finally {
    await db.close();
  }
}, 30000);
