import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SLASH_COMMANDS, expandSlashCommand, filterSlashCommands, slashCommandFor, slashQuery } from "../src/lib/slashCommands.js";

const names = (q: string) => filterSlashCommands(q).map((c) => c.name);

describe("slash commands", () => {
  it("opens only for a slash at the start with no space yet", () => {
    assert.equal(slashQuery("/"), "");
    assert.equal(slashQuery("/hear"), "hear");
    assert.equal(slashQuery("/Hearing-Prep"), "hearing-prep");
    assert.equal(slashQuery("hello /"), null, "a slash later in the message is just text");
    assert.equal(slashQuery("/hearing-prep for Monday"), null, "once a space is typed the list closes");
    assert.equal(slashQuery("/etc/hosts"), null, "a path is not a command");
    assert.equal(slashQuery(""), null);
  });

  it("lists every command for a bare slash", () => {
    assert.deepEqual(names(""), SLASH_COMMANDS.map((c) => c.name));
    assert.ok(SLASH_COMMANDS.some((c) => c.name === "hearing-prep"));
  });

  it("filters by name first, then by keyword and description", () => {
    assert.deepEqual(names("hear"), ["hearing-prep"]);
    assert.ok(names("c").length > 1 && names("c").every((n) => n.includes("c") || SLASH_COMMANDS.find((c) => c.name === n)));
    assert.ok(names("brief").includes("hearing-prep"), "a keyword finds the command");
    assert.ok(names("ipc").includes("old-to-new"));
    assert.ok(names("hearingprep").includes("hearing-prep"), "typing without the hyphen still finds it");
    assert.deepEqual(names("zzzz"), [], "nothing matches: the list stays closed and Enter sends the message");
  });

  it("puts names that start with the letters ahead of names that only contain them", () => {
    const r = names("cite");
    assert.equal(r[0], "cite");
  });

  it("finds the command a message starts with", () => {
    assert.equal(slashCommandFor("/cross-exam Mr. Rao")?.name, "cross-exam");
    assert.equal(slashCommandFor("/cite")?.name, "cite");
    assert.equal(slashCommandFor("/nonsense hello"), null);
    assert.equal(slashCommandFor("not a command"), null);
  });

  it("expands a typed command with extra words, and leaves everything else alone", () => {
    const cross = expandSlashCommand("/cross-exam Mr. Rao, the investigating officer");
    assert.ok(cross?.endsWith("Witness: Mr. Rao, the investigating officer"), "words are added after the prompt's 'Witness: '");
    const hearing = expandSlashCommand("/hearing-prep focus on bail");
    assert.ok(hearing?.startsWith("Prepare me for the next hearing") && hearing.endsWith("Also: focus on bail"));
    assert.equal(expandSlashCommand("/hearing-prep"), null, "a bare command is chosen from the list, not expanded on send");
    assert.equal(expandSlashCommand("/unknown thing"), null);
    assert.equal(expandSlashCommand("what is section 479?"), null);
  });

  it("keeps commands well-formed", () => {
    const seen = new Set<string>();
    for (const c of SLASH_COMMANDS) {
      assert.match(c.name, /^[a-z]+(-[a-z]+)*$/);
      assert.ok(!seen.has(c.name), `duplicate ${c.name}`);
      seen.add(c.name);
      assert.ok(c.description.length > 10 && c.prompt.length > 40);
      if (c.needsMatter) assert.match(c.prompt, /this matter|the papers/i, `${c.name} says which matter it means`);
    }
  });
});
