/**
 * Downloads and optimises the scanned materials, furniture and sky panoramas
 * used by the galleries. All of them are CC0 from polyhaven.com. The bookcases,
 * desk and easel are not: see public/models/props/CREDITS.txt.
 *
 *   node scripts/fetch-assets.mjs            # everything that is missing
 *   node scripts/fetch-assets.mjs --force    # rebuild everything
 *
 * Output (committed, so a normal checkout never needs to run this):
 *   public/textures/<name>/{color,normal,rough}.webp
 *   public/models/props/<name>.glb
 *   public/skies/<name>.webp
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";

const run = promisify(execFile);
const force = process.argv.includes("--force");
const ROOT = path.resolve(import.meta.dirname, "..", "public");
const HEADERS = { "User-Agent": "asset-fetch/1.0" };

const TEXTURES = [
  "white_sandstone_blocks_02", "floor_tiles_02", "painted_plaster_wall", "plastered_wall_04",
  "floor_tiles_06", "dark_wooden_planks", "wooden_panels", "quatrefoil_jacquard_fabric",
  "diagonal_parquet", "herringbone_parquet", "marble_01", "plank_flooring_04",
  "white_plaster_02", "old_planks_02", "interior_tiles", "yellow_plaster",
  "terracotta_floor_tiles", "red_brick", "wood_floor_worn", "concrete_floor_worn_001",
  "concrete_wall_008", "clay_plaster", "smooth_concrete_floor", "weathered_planks",
  "coast_sand_01",
];

const MODELS = [
  "Chandelier_03", "lantern_chandelier_01", "marble_bust_01", "horse_statue_01", "lion_head",
  "ornate_mirror_01", "Sofa_01", "sofa_02", "ArmChair_01", "GreenChair_01",
  "painted_wooden_bench", "painted_wooden_sofa", "painted_wooden_chair_01", "WoodenChair_01",
  "gallinera_chair", "ClassicConsole_01", "vintage_grandfather_clock_01", "brass_candleholders",
  "GothicCabinet_01", "potted_plant_01", "potted_plant_02", "pachira_aquatica_01",
  "mid_century_lounge_chair", "modern_arm_chair_01", "barrel_stove", "wooden_crate_01",
  "wooden_stool_01", "wooden_table_02", "round_wooden_table_01", "antique_ceramic_vase_01",
  "brass_vase_03", "carved_wooden_elephant", "hanging_industrial_lamp", "metal_stool_01",
  "modern_ceiling_lamp_01", "WoodenTable_01", "mantel_clock_01", "planter_pot_clay",
  "Ottoman_01", "spray_paint_bottles",
];

const SKIES = [
  "kloofendal_48d_partly_cloudy_puresky", "symmetrical_garden_02", "ludwikowice_farmland",
  "the_sky_is_on_fire", "lythwood_field", "dry_hay_field", "goegap", "urban_street_04",
  "qwantani_moonrise_puresky", "kiara_1_dawn", "citrus_orchard",
];

/** Strongly dyed cloth is stored in greyscale so each room can dye it anew. */
const UNDYED = new Set(["quatrefoil_jacquard_fabric"]);

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res;
    if (attempt >= 4 || res.status === 404) throw new Error(`HTTP ${res.status} ${url}`);
    await new Promise((r) => setTimeout(r, 800 * attempt));
  }
}
const buffer = async (url) => Buffer.from(await (await get(url)).arrayBuffer());

async function texture(name) {
  const dir = path.join(ROOT, "textures", name);
  if (!force && existsSync(path.join(dir, "rough.webp"))) return;
  const files = await (await get(`https://api.polyhaven.com/files/${name}`)).json();
  const pick = (...keys) => {
    const k = keys.find((key) => files[key]?.["1k"]?.jpg);
    if (!k) throw new Error(`${name}: none of ${keys} (has ${Object.keys(files)})`);
    return files[k]["1k"].jpg.url;
  };
  await mkdir(dir, { recursive: true });
  const save = async (url, file, quality) => {
    let img = sharp(await buffer(url)).resize(1024, 1024);
    if (file === "color.webp" && UNDYED.has(name)) img = img.greyscale().normalise().linear(0.7, 60);
    await img.webp({ quality }).toFile(path.join(dir, file));
  };
  await Promise.all([
    save(pick("Diffuse", "diffuse", "col_1", "col_01", "col_02", "coll1"), "color.webp", 82),
    save(pick("nor_gl"), "normal.webp", 88),
    save(pick("Rough", "rough"), "rough.webp", 75),
  ]);
}

async function model(name) {
  const out = path.join(ROOT, "models", "props", `${name}.glb`);
  if (!force && existsSync(out)) return;
  const files = await (await get(`https://api.polyhaven.com/files/${name}`)).json();
  const src = files.gltf["1k"].gltf;
  const tmp = await mkdtemp(path.join(tmpdir(), "gallery-"));
  try {
    const main = path.join(tmp, "model.gltf");
    await writeFile(main, await buffer(src.url));
    await Promise.all(
      Object.entries(src.include).map(async ([rel, f]) => {
        const p = path.resolve(tmp, rel);
        if (!p.startsWith(tmp + path.sep)) throw new Error(`unsafe path ${rel}`);
        await mkdir(path.dirname(p), { recursive: true });
        await writeFile(p, await buffer(f.url));
      })
    );
    await mkdir(path.dirname(out), { recursive: true });
    await optimise(main, out);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

function optimise(input, output) {
  return run("npx", [
    "-y", "@gltf-transform/cli@4", "optimize", input, output,
    "--compress", "meshopt", "--texture-compress", "webp", "--texture-size", "1024",
    "--simplify-error", "0.0008",
  ]);
}

async function sky(name) {
  const out = path.join(ROOT, "skies", `${name}.webp`);
  if (!force && existsSync(out)) return;
  const jpg = await buffer(
    `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${name}.jpg`
  );
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(jpg, { limitInputPixels: false }).resize(4096, 2048).webp({ quality: 80 }).toFile(out);
}

async function pool(jobs, size) {
  const failed = [];
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let job; (job = queue.shift()); ) {
        try {
          await job.run();
          console.log("ok  ", job.name);
        } catch (e) {
          failed.push(job.name);
          console.error("FAIL", job.name, String(e.message).slice(0, 300));
        }
      }
    })
  );
  return failed;
}

const failed = await pool(
  [
    ...TEXTURES.map((n) => ({ name: `texture ${n}`, run: () => texture(n) })),
    ...SKIES.map((n) => ({ name: `sky ${n}`, run: () => sky(n) })),
    ...MODELS.map((n) => ({ name: `model ${n}`, run: () => model(n) })),
  ],
  4
);
if (failed.length) {
  console.error(`\n${failed.length} failed`);
  process.exit(1);
}
