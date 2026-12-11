"""Compute the shared SC Trade ladder estimates with Broken Oath Builder's live simulator."""

import concurrent.futures
import hashlib
import json
import os
import pathlib
import sys
import time
from collections import Counter
from contextlib import contextmanager
from urllib.error import HTTPError
from urllib.parse import urlsplit

from ladder_index import exact_profile_time, read

SIMULATE = """heroes => heroes.map(hero => {
  const ch = window.BOLadderChar(hero), gd = window.GD, rl = hero.rupture_level;
  const deep = gd.deep || {}, levels = deep.LadderMonsterLevels || [], max = deep.MapMaxLevel || 80;
  const enemyLevel = rl > 0 ? (rl <= max || !levels.length ? rl : levels[Math.min(rl-max, levels.length)-1]) : undefined;
  const stats = {};
  const add = (group, label, value) => {
    if (Number.isFinite(value)) (stats[group] ??= {})[label] = Math.round(value * 100) / 100;
  };
  let ehp = null;
  if (ch.items.length && window.ladderDefence) {
    const d = window.ladderDefence(ch), H = gd.scaling.Hero || {};
    const resist = (d.resParts || []).map(([,v]) => Math.min(H.ResistCap || 75,v));
    if (resist.length) {
      // Same average-resistance and avoidance model as Builder's ladder.
      const avg = resist.reduce((a,b)=>a+b,0)/resist.length;
      const eff = d.evasion*(H.EvasionScale||0)/(1+(enemyLevel||ch.level||1)*(H.EvasionMlvlFactor||0));
      const evade = H.EvasionBase && eff>0 ? Math.min((H.EvasionMax||75)/100,1-H.EvasionBase/(H.EvasionBase+eff)) : 0;
      ehp = Math.round((d.life+d.es)/Math.max(.02,Math.max(.05,1-avg/100)*(1-.5*evade)));
    }
    for (const [label,value] of Object.entries({Life:d.life,'Energy shield':d.es,Armour:d.armour,Evasion:d.evasion,...d.attr})) add('Defence',label,value);
    for (const [type,value] of d.resParts || []) add('Defence',type+' resistance (%)',Math.min(H.ResistCap||75,value));
  }
  const curses = Object.fromEntries(ch.hotbar.filter(id => gd.curses[id]).map(id => [id, {on:true,dread:0}]));
  const damage = hero.build.skill_damage || {};
  const skills = Object.keys(damage).filter(id => id !== 'hidden' && damage[id]>0).sort((a,b)=>damage[b]-damage[a]);
  if(hero.main_skill && hero.main_skill!=='hidden' && !skills.includes(hero.main_skill))skills.push(hero.main_skill);
  const bySkill = Object.create(null);
  const types = new Set(['Physical','Fire','Cold','Lightning','Poison','Chaos']);
  const ailments = {poison:'Poison',ignite:'Fire',bleed:'Physical',entropy:'Chaos'};
  function mix(r) {
    if (!r.hitDpsByType || typeof r.hitDpsByType !== 'object' || Array.isArray(r.hitDpsByType)) return null;
    const parts = {};
    for (const [type,value] of Object.entries(r.hitDpsByType)) {
      if (!types.has(type) || !Number.isFinite(value) || value < 0) return null;
      if (value) parts[type] = value;
    }
    for (const [key,type] of Object.entries(ailments)) {
      const value = r[key+'Dps'];
      if (!Number.isFinite(value) || value < 0) return null;
      if (value) parts[type] = (parts[type] || 0) + value;
    }
    const sum = Object.values(parts).reduce((a,b)=>a+b,0);
    return sum > 0 && Math.abs(sum-r.totalDps) <= r.totalDps*1e-6 ? parts : null;
  }
  let primary = null;
  for (const [position,id] of skills.entries()) {
    // Limit extra work without changing which skill supplies the existing headline estimate.
    if (primary && position >= 8) break;
    ch.mainSkill=id;
    try {
      const r=window.BOSim.calcSkill(gd,ch,id,{enemyRarity:'boss',enemyLevel,ruptureLevel:rl||undefined,curses});
      if(r && !r.error && !r.unsupported && Number.isFinite(r.totalDps) && r.totalDps>0) {
        if (position < 8) bySkill[id] = {dps:r.totalDps,by_type:mix(r)};
        if (primary) continue;
        primary = [Math.round(r.totalDps),id];
        for (const [label,value] of Object.entries({'Skill panel DPS':r.panelDps,'Average hit':r.hitAvg,'Average hit with crits':r.hitAvgCrit})) add('Offence',label,value);
        for (const [label,value] of Object.entries({'Crit chance (%)':r.crit?.chance,'Crit multiplier (%)':r.crit?.multi,'Uses per second':r.speed?.usesPerSec,'Hits per second':r.hits?.hitsPerSec})) add('Crit and speed',label,value);
        for (const key of ['poison','ignite','bleed','shock']) add('Ailments',key+' chance (%)',r.ailments?.[key]?.chance);
        for (const type of Object.keys(r.hit||{})) add('On the enemy',type+' resistance (%)',r.mitig?.[type]?.effRes);
      }
    } catch { continue; }
  }
  return [hero.hero,...(primary || [null,null]),ehp,stats,bySkill];
})"""


BUILDER_URL = "https://builder.lilshrimper.dev/"
BUILDER_BUNDLE = urlsplit(BUILDER_URL + "app.js")


def is_builder_bundle(response):
    url = urlsplit(response.url)
    return (
        response.ok
        and response.request.resource_type == "script"
        and (url.scheme, url.netloc, url.path)
        == (BUILDER_BUNDLE.scheme, BUILDER_BUNDLE.netloc, BUILDER_BUNDLE.path)
    )


def capture_provenance(page, responses):
    # Read the bytes that the simulator page loaded, not a second network fetch.
    # A missing or ambiguous response does not imply a known script revision.
    script = None
    if len(responses) == 1:
        response = responses[0]
        body = response.body()
        if body:
            script = {"url": response.url, "sha256": hashlib.sha256(body).hexdigest()}
    data = page.evaluate(
        """() => {
          const gd = window.GD;
          if (!gd) return null;
          const {schema, apiBuild, steamBuild, filesAt} = gd;
          return {schema, apiBuild, steamBuild, filesAt, json: JSON.stringify(gd)};
        }"""
    )
    if data:
        raw = data.pop("json")
        data["sha256"] = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return {"script": script, "game_data": data}


def record_estimates(ladder, estimates, build_versions, provenance, profile_times=None):
    ladder["sim_provenance"] = provenance
    for hero in ladder["heroes"]:
        uid = hero["hero"]
        result = estimates.get(uid, (None, None, None, {}))
        hero["sim_dps"], hero["sim_skill"], hero["ehp"], hero["sim_stats"] = result[:4]
        hero.pop("sim_skill_damage", None)
        if len(result) > 4 and result[4]:
            hero["sim_skill_damage"] = result[4]
        hero.pop("sim_context", None)
        if hero["sim_dps"] is not None or hero["ehp"] is not None:
            hero["sim_context"] = {
                "profile_updated_at": (profile_times or {}).get(uid),
                "rupture_level": hero.get("rupture_level"),
            }
        if hero["sim_dps"] is not None:
            hero["sim_profile_saved_on_build"] = build_versions.get(uid)
        else:
            hero.pop("sim_profile_saved_on_build", None)


def sim_profile_matches(data, hero, league):
    return (
        isinstance(data, dict)
        and isinstance(data.get("build"), dict)
        and data.get("hero") == hero["hero"]
        and data.get("league") == league
    )


def read_sim_profile(hero, league, *, keep_payload=False, cached=None):
    if sim_profile_matches(cached, hero, league) and exact_profile_time(
        cached.get("updated_at"), hero.get("updated_at")
    ):
        data = cached
    else:
        try:
            data = read(hero["build"])
        except HTTPError as error:
            return None, "not found" if error.code == 404 else "unavailable"
        except (OSError, ValueError):
            return None, "unavailable"
    if not sim_profile_matches(data, hero, league):
        return None, "unverified"
    return (
        dict(
            hero,
            build=data["build"],
            profile_saved_on_build=data.get("saved_on_build"),
            profile_updated_at=data.get("updated_at"),
            **({"archive_payload": data} if keep_payload else {}),
        ),
        None,
    )


@contextmanager
def supplement_archives(path, ladder, heroes, missing, capture):
    saved = 0

    def reuse(uid, payload):
        nonlocal saved
        row = missing.get(uid)
        if payload is None or row is None:
            return
        try:
            checksum = capture(payload, row)
        except (ValueError, KeyError, TypeError, AttributeError, OSError):
            return
        row.update(
            profile_archive=checksum,
            archive_attempt=ladder["time"],
            archive_state="saved",
        )
        saved += 1

    try:
        yield reuse
    finally:
        if saved:
            ladder["profile_archive_coverage"] = {
                "saved": sum(
                    bool(hero.get("profile_archive")) for hero in ladder["heroes"]
                ),
                "public": len(heroes),
            }
            path.write_text(json.dumps(ladder, separators=(",", ":")))
            print(f"Archived {saved} additional exact profiles from simulation reads")


def save_partial(path, baseline, estimates, build_versions, provenance, profile_times):
    if not (provenance.get("script") and provenance.get("game_data")):
        return
    calculated = sum(result[0] is not None for result in estimates.values())
    if not calculated:
        return
    # Anchor to the completed primary snapshot, not an earlier collection or
    # mutable archive additions made while the simulator is still running.
    ledger = json.loads(baseline)
    record_estimates(ledger, estimates, build_versions, provenance, profile_times)
    ledger["sim_partial"] = True
    content = json.dumps(ledger, separators=(",", ":"), allow_nan=False)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(content, encoding="utf-8")
    temporary.replace(path)


class BuilderBatchTimeout(RuntimeError):
    """Chromium stopped a synchronous simulation at its execution deadline."""


def bounded_browser_batch(session, batch, *, timeout_ms=30_000):
    from playwright.sync_api import Error as PlaywrightError

    # JSON.parse, rather than a JS object literal, preserves the uploaded data
    # as data even if a field name has a special JavaScript meaning.
    payload = json.dumps(json.dumps(batch, separators=(",", ":"), allow_nan=False))
    try:
        response = session.send(
            "Runtime.evaluate",
            {
                "expression": f"({SIMULATE})(JSON.parse({payload}))",
                "timeout": timeout_ms,
                "returnByValue": True,
            },
        )
    except PlaywrightError as error:
        if "Protocol error (Runtime.evaluate): Execution was terminated" in str(error):
            raise BuilderBatchTimeout from error
        raise
    results = response.get("result", {}).get("value")
    if response.get("exceptionDetails") or not isinstance(results, list):
        raise RuntimeError("Builder did not return a simulation batch")
    return results


def open_simulator_page(browser):
    from playwright.sync_api import Error as PlaywrightError

    page = browser.new_page()
    # Reuse the character defence calculator supplied to Builder's ladder.
    page.add_init_script("""Object.defineProperty(window,'BOLadder',{
      configurable:true,set(factory){
        Object.defineProperty(window,'BOLadder',{configurable:true,writable:true,value:ctx=>{
          window.ladderDefence=ctx.defence; return factory(ctx);
        }});
      }
    });""")
    bundles = []
    page.on(
        "response",
        lambda response: (
            bundles.append(response) if is_builder_bundle(response) else None
        ),
    )
    page.goto(BUILDER_URL, wait_until="domcontentloaded")
    page.wait_for_function(
        "() => !!(window.GD?.deep && window.BOSim?.calcSkill && window.BOLadderChar)",
        timeout=60000,
    )
    try:
        provenance = capture_provenance(page, bundles)
    except PlaywrightError as error:
        print(f"Builder provenance unavailable: {error}")
        provenance = {"script": None, "game_data": None}
    return page, page.context.new_cdp_session(page), provenance


def simulate(folder, *, archive_capture=None, profiles_by_path=None, partial_path=None):
    from playwright.sync_api import sync_playwright

    path = pathlib.Path(folder) / "ladder.json"
    baseline = path.read_text()
    ladder = json.loads(baseline)
    heroes = [h for h in ladder["heroes"] if h.get("has_build") and h.get("build")]

    if not heroes:
        print("No published build profiles in this league")
        return

    league = ladder.get("league")
    if not isinstance(league, str) or not league:
        raise ValueError("Ladder index lacks the expected league")

    estimates = {}
    build_versions = {}
    profile_times = {}
    rejected = Counter()
    missing = (
        {h["hero"]: h for h in heroes if not h.get("profile_archive")}
        if archive_capture
        else {}
    )
    with (
        supplement_archives(
            path, ladder, heroes, missing, archive_capture
        ) as reuse_archive,
        sync_playwright() as pw,
        concurrent.futures.ThreadPoolExecutor(10) as pool,
    ):
        browser = pw.chromium.launch(
            executable_path=os.environ.get("LADDER_CHROMIUM") or None
        )
        page, session, provenance = open_simulator_page(browser)
        by_path = profiles_by_path or {}
        print(
            f"Builder ready for {league}: {len(heroes)} profiles, "
            f"{len(by_path)} exact envelopes retained from indexing",
            flush=True,
        )
        profiles = pool.map(
            lambda hero: read_sim_profile(
                hero,
                league,
                keep_payload=hero["hero"] in missing,
                cached=by_path.get(hero["build"]),
            ),
            heroes,
        )
        batch = []
        batches = 0
        builder_seconds = 0.0
        timed_out_batches = 0

        def evaluate_batch():
            nonlocal batches, builder_seconds, timed_out_batches, page, session
            print(f"Evaluating batch {batches + 1} for {league}", flush=True)
            start = time.monotonic()
            timed_out = False
            try:
                results = bounded_browser_batch(session, batch)
            except BuilderBatchTimeout:
                timed_out = True
                timed_out_batches += 1
                rejected["Builder execution timed out"] += len(batch)
                print(
                    f"::warning::Builder batch {batches + 1} timed out for {league}; skipping it",
                    flush=True,
                )
                if (
                    timed_out_batches > 3
                    or not provenance.get("script")
                    or not provenance.get("game_data")
                ):
                    raise RuntimeError("Cannot safely restart Builder")
                page.close()
                page, session, restarted = open_simulator_page(browser)
                if restarted != provenance:
                    raise RuntimeError("Builder source changed after timeout")
                results = []
            for uid, *result in results:
                estimates[uid] = result
            elapsed = time.monotonic() - start
            builder_seconds += elapsed
            batches += 1
            if not timed_out:
                print(
                    f"Evaluated batch {batches} for {league} in {elapsed:.1f}s",
                    flush=True,
                )
            if partial_path is not None and (batches == 1 or batches % 5 == 0):
                try:
                    save_partial(
                        partial_path,
                        baseline,
                        estimates,
                        build_versions,
                        provenance,
                        profile_times,
                    )
                except (OSError, ValueError):
                    print(
                        f"::warning::Could not save simulation progress for {league}",
                        flush=True,
                    )
            if batches % 5 == 0:
                print(
                    f"Simulated {batches} batches for {league} "
                    f"(browser {builder_seconds:.1f}s)",
                    flush=True,
                )
            batch.clear()

        for hero, reason in profiles:
            if hero is None:
                rejected[reason] += 1
                continue
            # Keep raw payload out of the browser and public ranking JSON.
            reuse_archive(hero["hero"], hero.pop("archive_payload", None))
            build_versions[hero["hero"]] = hero.pop("profile_saved_on_build")
            profile_times[hero["hero"]] = hero.pop("profile_updated_at")
            batch.append(hero)
            if len(batch) == 20:
                evaluate_batch()
        if batch:
            evaluate_batch()
    if rejected:
        counts = ", ".join(
            f"{reason}: {count}" for reason, count in sorted(rejected.items())
        )
        print(f"Skipped {sum(rejected.values())}/{len(heroes)} profiles ({counts})")
    if not any(result[0] for result in estimates.values()):
        raise RuntimeError("Builder returned no valid DPS estimates")
    record_estimates(ladder, estimates, build_versions, provenance, profile_times)
    if timed_out_batches:
        ladder["sim_partial"] = True
    path.write_text(json.dumps(ladder, separators=(",", ":")))
    print(
        f"Sim DPS available for {sum(result[0] is not None for result in estimates.values())}/{len(heroes)} heroes"
    )


if __name__ == "__main__":
    simulate(sys.argv[1])
