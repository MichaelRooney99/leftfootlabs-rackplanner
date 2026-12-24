import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import request from "supertest";

const TEST_DB_PATH = path.join(os.tmpdir(), `rackplanner-power-route-test-${Date.now()}-${process.pid}.db`);
process.env.RACKPLANNER_DB_PATH = TEST_DB_PATH;

const { db, migrate } = await import("../db/index.js");
const { createApp } = await import("../app.js");
const app = createApp();
const runtime = (watts: string | number) => request(app).get(`/api/power/runtime?watts=${watts}`);

describe("GET /api/power/runtime", () => {
  beforeAll(() => migrate());
  afterAll(() => {
    db.close();
    for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${TEST_DB_PATH}${suffix}`, { force: true });
  });

  it("returns the measured time for a load that was tested", async () => {
    const res = await runtime(0.25 * 510);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      watts: 127.5,
      upsWatts: 510,
      seconds: 600,
      floorChargePct: 27,
      confidence: "measured",
      testedRange: "inside",
    });
  });

  it("interpolates between tests, and still counts that as inside the tested range", async () => {
    const { body } = await runtime(221.03);
    expect(body).toMatchObject({ confidence: "interpolated", testedRange: "inside", floorChargePct: 68 });
    expect(body.seconds).toBeGreaterThan(150);
    expect(body.seconds).toBeLessThan(270);
  });

  it("says which side of the tests a load falls on", async () => {
    expect((await runtime(30)).body).toMatchObject({ testedRange: "below", confidence: "extrapolated-by-load", seconds: 1530 });
    expect((await runtime(300)).body).toMatchObject({ testedRange: "above", confidence: "extrapolated-by-load", seconds: 150 });
  });

  it("refuses anything that isn't a wattage above zero", async () => {
    for (const bad of ["", "abc", "0", "-5", "Infinity"]) expect((await runtime(bad)).status).toBe(400);
    expect((await request(app).get("/api/power/runtime")).status).toBe(400);
    expect((await request(app).get("/api/power/runtime?watts=5&watts=6")).status).toBe(400);
  });
});
