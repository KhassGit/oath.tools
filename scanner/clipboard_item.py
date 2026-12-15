"""Read a fresh item export from the foreground game, then release the clipboard."""

import ctypes
import re
import time
from ctypes import wintypes


def one_typo(left, right):
    """Accept one mistyped, missing or extra character in a long catalogue name."""
    if min(len(left), len(right)) < 6 or abs(len(left) - len(right)) > 1:
        return False
    if len(left) > len(right):
        left, right = right, left
    for i, char in enumerate(left):
        if char != right[i]:
            return left[i + (len(left) == len(right)) :] == right[i + 1 :]
    return True


def repair_unique_line(line, templates):
    # Correct one word only when every other word and every fixed number agrees.
    body, separator, suffix = line.partition(" ·")
    tokens = re.findall(r"[a-z]+|[+-]?\d+(?:\.\d+)?", body.casefold())
    candidates = set()
    for template in templates:
        parts = re.findall(r"[a-z]+|[+-]?\d+(?:\.\d+)?", template.casefold())
        if len(tokens) != len(parts):
            continue
        rolls = []
        mistakes = 0
        for word, reference in zip(tokens, parts):
            if reference in ("x", "y") and re.fullmatch(r"[+-]?\d+(?:\.\d+)?", word):
                rolls.append(word.lstrip("+"))
            elif word != reference:
                if (
                    not word.isalpha()
                    or not reference.isalpha()
                    or not one_typo(word, reference)
                ):
                    break
                mistakes += 1
        else:
            if mistakes == 0:
                return line
            if mistakes == 1:
                numbers = iter(rolls)
                candidates.add(
                    re.sub(
                        r"\b[XY]\b", lambda _, values=numbers: next(values), template
                    )
                )
    return candidates.pop() + separator + suffix if len(candidates) == 1 else line


ROLL_GRADE = re.compile(
    r"(?:[A-Z]+ )+RARE\s*·\s*its rolled lines count (\d+)% more", re.IGNORECASE
)


def roll_bonus(text):
    for line in text.splitlines()[:5]:
        match = ROLL_GRADE.fullmatch(line.strip().removesuffix("\\").rstrip())
        if match:
            return int(match[1])
    return 0


def observed_base_grade(text):
    """Return only a clean Base Grade header, never the nearby scaling percentage."""
    grades = set()
    for line in text.splitlines()[:16]:
        match = re.match(
            r"^\s*base\s+grade\s*:?\s*(\d{1,3})(?=\s|[,.;]|$)",
            line,
            re.IGNORECASE,
        )
        if match:
            number = int(match[1])
            if not 1 <= number <= 100:
                return None
            grades.add(number)
    return grades.pop() if len(grades) == 1 else None


def decorated_base(title, slot, names, slots, base_types):
    """Match a catalog base inside a single-line non-unique item title."""
    category = " ".join(re.sub(r"\s+\d+\s*[x×]\s*\d+$", "", slot).casefold().split())
    if not category:
        return []
    title = " ".join(title.casefold().split())
    matches = [
        (key, match.span())
        for key, name in names
        if key in slots and name.casefold() in title
        for match in re.finditer(
            r"(?<!\w)" + re.escape(name.casefold()) + r"(?!\w)", title
        )
    ]
    # A shorter name inside a variant is never a fallback for that variant.
    matches = [
        (key, (start, end))
        for key, (start, end) in matches
        if not any(
            low <= start and end <= high and (low, high) != (start, end)
            for _, (low, high) in matches
        )
    ]
    candidates = set()
    for key, (start, _) in matches:
        declared = {slots[key][0].casefold(), base_types.get(key, "").casefold()}
        compatible = (
            category in declared
            or (
                "idol" in declared
                and (category == "idol" or category.endswith(" idol"))
            )
            or ("dwarvenrune" in declared and category == "dwarven rune")
        )
        if compatible and not re.search(
            r"\b(?:core touched|ashen|gnome[- ]made|gnomish|dwarf[- ]made|dwarven)$",
            title[:start].rstrip(),
        ):
            candidates.add(key)
    return list(candidates)


# A detailed unique export can append a metadata paragraph after its rolls.
# Only consume the complete known layout; an unknown line must stay visible
# to the ambiguity guard rather than become a modifier or trusted metadata.
UNIQUE_REQUIREMENTS = re.compile(
    r"Requires Level \d+(?:, (?:Str|Dex|Int) \d+){0,3}", re.IGNORECASE
)
UNIQUE_LEVEL = re.compile(r"Item Level\s*:?\s*(\d+)", re.IGNORECASE)
UNIQUE_RED_TIER = re.compile(r"Red Tier (?:IV|III|II|I|V)", re.IGNORECASE)


def unique_footer_level(rows):
    if not 1 <= len(rows) <= 3:
        return None
    if UNIQUE_REQUIREMENTS.fullmatch(rows[0]):
        rows = rows[1:]
    if rows and UNIQUE_RED_TIER.fullmatch(rows[-1]):
        rows = rows[:-1]
    if len(rows) != 1 or not (level := UNIQUE_LEVEL.fullmatch(rows[0])):
        return None
    return level


def parse_item(
    text,
    bases,
    uniques,
    intrinsic,
    slots,
    primal_ids=(),
    flavours=None,
    *,
    base_types=None,
    base_aliases=None,
    unique_aliases=None,
    diagnostics=None,
    matches_affix=None,
):
    if not text or len(text) > 32768 or "\0" in text:
        return
    lines = [
        line.strip().removesuffix("\\").rstrip()
        for line in text.splitlines()
        if line.strip()
    ]
    if not lines or len(lines) > 256:
        return
    title = lines[0]

    def identity(value):
        return re.sub(r"[\W_]+", "", value.casefold())

    base_names = set(bases.items()) | {
        (key, name)
        for key, names in (base_aliases or {}).items()
        if key in bases
        for name in names
    }
    # Stackable rune and jewel exports may lead with their exact catalog name.
    stack = {
        key
        for key, name in base_names
        if key.startswith(("rune_", "matpack_"))
        and title.casefold() in (name.casefold(), name.casefold() + " rune")
    }
    if len(stack) == 1 and (len(lines) == 1 or "·" not in lines[1]):
        return (next(iter(stack)), "", "", title, [], [], "clipboard", None)
    if len(lines) < 2:
        return

    def compact_header(index):
        return re.fullmatch(
            r"(.+?)\s*·\s*(Normal|Magic|Rare|Unique)(?:\s+(.+))?",
            lines[index],
            re.IGNORECASE,
        )

    header = compact_header(1)
    body_start = 2
    unfamiliar = False

    def rarity_at(index):
        if index >= len(lines):
            return None
        return re.fullmatch(
            r"Rarity:\s*(Normal|Magic|Rare|Unique)(?:\s*·\s*(.+))?",
            lines[index],
            re.IGNORECASE,
        )

    if header:
        name, rarity, slot = header.groups()
    else:
        body_start = 2 if lines[1].casefold().startswith("rarity:") else 3
        if body_start == 3 and len(lines) > 2 and ROLL_GRADE.fullmatch(lines[2]):
            body_start += 1
        rarity_line = rarity_at(body_start - 1)
        if rarity_line:
            name = title if body_start == 2 else lines[1]
            if (
                body_start > 2
                and ":" in name
                and not any(
                    identity(name) == identity(value) for _, value in base_names
                )
            ):
                name = title
                unfamiliar = True
        else:
            # Unknown metadata before a recognizable header must not erase a
            # proven item identity. Only look in the short header, not the body.
            stop = next(
                (i for i, row in enumerate(lines) if re.fullmatch(r"[-─—]{3,}", row)),
                len(lines),
            )
            known_names = {identity(value) for _, value in base_names}
            later = []
            for index in range(1, min(6, stop)):
                if match := rarity_at(index):
                    later.append((index, None, match))
                elif (match := compact_header(index)) and identity(
                    match[1]
                ) in known_names:
                    later.append((index, match, None))
            if len(later) != 1:
                return
            index, header, rarity_line = later[0]
            accepted = {
                identity(row) for row in lines[1:index] if identity(row) in known_names
            }
            if header:
                name, rarity, slot = header.groups()
                accepted.add(identity(name))
            else:
                name = next(iter(accepted), title)
            if len(accepted) > 1:
                return
            body_start = index + 1
            unfamiliar = True
        if not header:
            rarity, slot = rarity_line.groups()
    candidates = sorted({key for key, v in base_names if identity(v) == identity(name)})
    if (
        not candidates
        and not header
        and (body_start == 2 or unfamiliar)
        and slot
        and rarity.lower() != "unique"
    ):
        candidates = decorated_base(title, slot, base_names, slots, base_types or {})
    if len(candidates) > 1 and slot:
        candidates = [
            k for k in candidates if slots.get(k, [""])[0].casefold() == slot.casefold()
        ]
    uid = ""
    if rarity.lower() == "unique":
        export_name = title
        if title.casefold().startswith("emberforged ") and any(
            row.casefold().startswith("emberforged:") for row in lines[2:]
        ):
            export_name = title.split(None, 1)[1]
        known = {(key, entry[0], entry[1]) for key, entry in uniques.items()} | {
            (key, name, base)
            for key, aliases in (unique_aliases or {}).items()
            if key in uniques
            for name, base in aliases
        }
        matches = sorted(
            {
                (key, base)
                for key, name, base in known
                if identity(name) == identity(export_name) and base in candidates
            }
        )
        if not matches:
            matches = [
                (key, entry[1])
                for key, entry in uniques.items()
                if (
                    entry[1] in candidates
                    and one_typo(identity(entry[0]), identity(export_name))
                )
                or (
                    not candidates
                    and identity(entry[0]) == identity(export_name)
                    and one_typo(identity(bases.get(entry[1], "")), identity(name))
                )
            ]
        if len(matches) > 1:
            metadata = "\n".join(lines[1:]).split("--------", 1)[0]
            markers = re.findall(
                r"(?i)(?:^|[·\n])\s*(non[- ]primal|primal)\s*(?=$|[·\n])", metadata
            )
            if (
                not markers
                and any(re.fullmatch(r"-{3,}", row) for row in lines)
                and len({pair[0] in primal_ids for pair in matches}) > 1
            ):
                matches = [pair for pair in matches if pair[0] not in primal_ids]
            if markers:
                matches = [
                    pair
                    for pair in matches
                    if (pair[0] in primal_ids) == (markers[0].lower() == "primal")
                ]
            # Some uniques share the display name but grant different Aspects,
            # supports or keystones. Intersect only exact, observed mod lines.
            variants = {
                k: {line.strip().casefold() for line in uniques[k][2]}
                for k, _ in matches
            }
            possible = set(variants)
            for line in lines[2:]:
                supporting = {
                    k for k, mods in variants.items() if line.casefold() in mods
                }
                if supporting:
                    possible.intersection_update(supporting)
            matches = [pair for pair in matches if pair[0] in possible]
        if len(matches) != 1:
            return
        uid, base = matches[0]
        if diagnostics is not None and (
            base != uniques[uid][1]
            or any(
                other_base != base
                for _, other_base in (unique_aliases or {}).get(uid, ())
            )
        ):
            diagnostics["legacy_base"] = base
    elif len(candidates) == 1:
        base = candidates[0]
    else:
        return
    sections = re.split(r"(?m)^[-─—]{3,}$", "\n".join(lines[body_start:]))
    ilvl = re.search(r"(?im)^Item level\s*:?\s*(\d+)\b", sections[0])
    implicit = []
    explicit = []
    expected = {s.casefold() for s in intrinsic.get(base, [])}
    mod_blocks = []
    for index, section in enumerate(sections[1:], 1):
        # Dwarven rune exports end with a separate usage paragraph, not a
        # third modifier block. Keep the fallback for unknown extra blocks.
        if (
            base == "dwarven_rune"
            and index == len(sections) - 1
            and re.fullmatch(
                r"Right-click: set it into a Dwarven Rune Socket in the passive tree"
                r" \(open from Rupture Level \d+ or Catacombs Depth \d+\)\. Taking it out is free\.",
                " ".join(section.split()),
                re.IGNORECASE,
            )
        ):
            continue
        rows = section.strip().splitlines()
        if uid and 1 <= len(mod_blocks) <= 2 and (level := unique_footer_level(rows)):
            tail = [part.strip() for part in sections[index + 1 :] if part.strip()]
            known_flavour = (flavours or {}).get(uid, "").casefold()
            ends_with_flavour = (
                len(tail) == 1 and " ".join(tail[0].split()).casefold() == known_flavour
            )
            if (not tail or ends_with_flavour) and (not ilvl or ilvl[1] == level[1]):
                ilvl = level
                continue
        if (
            not rows
            or (uid and rows[0].startswith(("Not for you?", "Works with:")))
            or (
                uid
                and flavours
                and " ".join(rows).casefold() == flavours.get(uid, "").casefold()
            )
        ):
            continue
        if re.match(
            r"^(Sockets?:|Forge Potential\b|Crafted:|Runes give\b)",
            rows[0],
            re.IGNORECASE,
        ):
            continue
        block = []
        for row in rows:
            if re.match(
                r"^(Sockets?:|Forge Potential\b|Crafted:|Runes give\b)",
                row,
                re.IGNORECASE,
            ):
                break
            if row.casefold().startswith(
                ("vowbound:", "older roll:", "works with:", "core touched:")
            ) or re.fullmatch(r"Changed in Patch \d+(?:\.\d+)*", row, re.IGNORECASE):
                continue
            block.append(row)
        if block:
            mod_blocks.append(block)
    if not unfamiliar and rarity.casefold() == "rare" and len(mod_blocks) > 2:
        # A rare item's comparison and action hints can be separate footer
        # sections. Only remove the exact UI shapes, after both modifier blocks.
        footer = mod_blocks[-1]
        if (
            re.fullmatch(r"right[ -]click:\s*equip", footer[0], re.IGNORECASE)
            and len(footer) == 2
            and re.fullmatch(
                r"shift\s*\+\s*right[ -]click:\s*salvage for [\d,]+ gold",
                footer[1],
                re.IGNORECASE,
            )
        ):
            mod_blocks.pop()
        footer = mod_blocks[-1]
        if (
            len(mod_blocks) > 2
            and footer[0].casefold() == "if equipped"
            and 2 <= len(footer) <= 9
            and all(
                re.fullmatch(r"[↑↓]\s*[+-]?\d[\d,.]*(?:%)?\s+\S.*", row)
                for row in footer[1:]
            )
        ):
            mod_blocks.pop()
    # Unique exports may finish with a separate flavour-text paragraph.
    if (
        uid
        and len(mod_blocks) == 3
        and all(row.endswith((".", "!", "?")) for row in mod_blocks[-1])
    ):
        mod_blocks.pop()
    # A help paragraph after an item with no known intrinsic can be mistaken
    # for the second half of an implicit/explicit pair. Recover only the known
    # prefix and do not auto-select filters from an ambiguous export.
    recover = (
        matches_affix
        and not uid
        and not unfamiliar
        and len(mod_blocks) >= 2
        and (
            len(mod_blocks) > 2
            or (
                not expected
                and all(matches_affix(base, row) for row in mod_blocks[0])
                and not all(matches_affix(base, row) for row in mod_blocks[1])
            )
        )
    )
    if recover:
        blocks = iter(mod_blocks)
        first = next(blocks)
        if expected and all(row.casefold() in expected for row in first):
            implicit.extend(first)
            first = next(blocks)
        for row in first:
            if row.casefold() in expected or not matches_affix(base, row):
                break
            explicit.append(row)
        mod_blocks = []
        if diagnostics is not None:
            diagnostics["identity_only"] = True
    if unfamiliar or len(mod_blocks) > 2:
        if diagnostics is not None:
            diagnostics["identity_only"] = True
        mod_blocks = []
    for index, block in enumerate(mod_blocks):
        for row in block:
            if (len(mod_blocks) == 2 and index == 0) or row.casefold() in expected:
                implicit.append(row)
                expected.discard(row.casefold())
            else:
                explicit.append(
                    repair_unique_line(row, uniques[uid][2]) if uid else row
                )
    return (
        base,
        uid,
        rarity.title(),
        title,
        explicit,
        implicit,
        "clipboard",
        int(ilvl[1]) if ilvl else None,
    )


COPY_POLL_INTERVAL = 0.008
COPY_MODIFIER_WAIT = 0.30
COPY_TEXT_WAIT = 0.65
INCOMPATIBLE_COPY_KEYS = (0x10, 0x12, 0x5B, 0x5C, 0x43)


def fresh_text(user, binding, diagnostics=None, *, expected_hwnd):
    if diagnostics is None:
        diagnostics = {}
    diagnostics["detail"] = "no-fresh-clipboard"
    if binding.casefold() == "ctrl+c":
        diagnostics["detail"] = "copy-hotkey-conflict"
        return
    hwnd = user.GetForegroundWindow()
    if not hwnd or hwnd != expected_hwnd:
        diagnostics["detail"] = "foreground-lost"
        return
    modifier_deadline = time.monotonic() + COPY_MODIFIER_WAIT
    # WM_HOTKEY arrives on keydown. Let Shift/Alt shortcuts release before
    # sending Ctrl+C, without ever redirecting the copy to another window.
    while any(user.GetAsyncKeyState(k) & 0x8000 for k in INCOMPATIBLE_COPY_KEYS):
        if hwnd != user.GetForegroundWindow():
            diagnostics["detail"] = "foreground-lost"
            return
        remaining = modifier_deadline - time.monotonic()
        if remaining <= 0:
            diagnostics["detail"] = "modifier-held"
            return
        time.sleep(min(COPY_POLL_INTERVAL, remaining))
    before = user.GetClipboardSequenceNumber()
    ctrl = bool(user.GetAsyncKeyState(0x11) & 0x8000)
    if hwnd != user.GetForegroundWindow():
        diagnostics["detail"] = "foreground-lost"
        return
    if not ctrl:
        user.keybd_event(0x11, 0, 0, 0)
    try:
        user.keybd_event(0x43, 0, 0, 0)
        user.keybd_event(0x43, 0, 2, 0)
    finally:
        if not ctrl:
            user.keybd_event(0x11, 0, 2, 0)
    kernel = ctypes.windll.kernel32
    user.GetClipboardData.restype = wintypes.HANDLE
    user.GetClipboardOwner.restype = wintypes.HWND
    user.GetWindowThreadProcessId.argtypes = [
        wintypes.HWND,
        ctypes.POINTER(wintypes.DWORD),
    ]
    kernel.GlobalLock.argtypes = [wintypes.HANDLE]
    kernel.GlobalLock.restype = ctypes.c_void_p
    kernel.GlobalUnlock.argtypes = [wintypes.HANDLE]
    kernel.GlobalSize.argtypes = [wintypes.HANDLE]
    kernel.GlobalSize.restype = ctypes.c_size_t
    pid = wintypes.DWORD()
    user.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    deadline = time.monotonic() + COPY_TEXT_WAIT
    while time.monotonic() < deadline and hwnd == user.GetForegroundWindow():
        if user.GetClipboardSequenceNumber() != before and user.OpenClipboard(None):
            try:
                owner = wintypes.DWORD()
                user.GetWindowThreadProcessId(
                    user.GetClipboardOwner(), ctypes.byref(owner)
                )
                if owner.value != pid.value:
                    diagnostics["detail"] = "clipboard-owner-mismatch"
                    return
                if not user.IsClipboardFormatAvailable(13):
                    diagnostics["detail"] = "clipboard-not-text"
                else:
                    diagnostics["detail"] = "clipboard-unreadable"
                    handle = user.GetClipboardData(13)
                    size = kernel.GlobalSize(handle) if handle else 0
                    if 2 <= size <= 65536:
                        addr = kernel.GlobalLock(handle)
                        if addr:
                            try:
                                if hwnd != user.GetForegroundWindow():
                                    diagnostics["detail"] = "foreground-lost"
                                    return
                                copied = ctypes.wstring_at(addr, size // 2).split(
                                    "\0", 1
                                )[0]
                                if copied:
                                    return copied
                            finally:
                                kernel.GlobalUnlock(handle)
            finally:
                user.CloseClipboard()
        time.sleep(COPY_POLL_INTERVAL)
    if hwnd != user.GetForegroundWindow():
        diagnostics["detail"] = "foreground-lost"
