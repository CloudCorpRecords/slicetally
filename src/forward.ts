/**
 * slicetally core: a forwarding client for the hosted
 * MCP server at https://fabtally.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://fabtally.com/mcp
 * and may be replaced with the SLICETALLY_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `slicetally error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://fabtally.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/fabtally-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "description": "FREE. Discovery: the live FDM printer fleet (id, name, bed/build volume mm, nozzle), the 12 filament materials (PLA, PETG, ABS, ASA, Nylon, PC, TPU + carbon-fiber variants), and the pricing model. Call this FIRST to pick a `printer` and `material` id. Personal & interactive use is FREE (fair-use limits); per-call x402 / prepaid credits apply to agents, production and high volume.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    },
    "name": "list_printers",
    "title": "List 3D printers, materials and pricing"
  },
  {
    "description": "FREE 3D-printing DFM / printability check for an STL/3MF/OBJ/PLY model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Default (full=false): a fast geometry-only read — printable verdict (yes/with-warnings/no), watertight/manifold, dimensions & volume, fits-on-bed, wall-thickness estimate vs the 0.4mm nozzle, overhang heuristic. Set full=true for the complete report with EXACT support-material grams/time and infill material-saving deltas from REAL slices (every field labelled exact vs heuristic). Both are FREE for personal/interactive use (fair-use limits); agents/high-volume use prepaid credits or the x402 lane.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "full": {
          "type": "boolean",
          "description": "false (default) = fast geometry-only read. true = full report with exact slice-derived support & material deltas (free for interactive use; counts toward the daily fair-use limit)."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "layer_height": {
          "type": "number",
          "minimum": 0.04,
          "maximum": 0.6,
          "description": "Explicit layer height mm; overrides `quality`. 0.04 up to the printer's max (0.3-0.4 mm on a 0.4 mm nozzle)."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "check_printability",
    "title": "Check 3D-print printability (DFM)"
  },
  {
    "description": "FREE (personal/interactive; fair-use limited — counts as ~4 slices). Orientation optimiser: really slices up to 4 candidate build orientations with automatic supports and recommends the one using the LEAST support material (exact, slice-derived), with the filament/time saved vs printing as-is and an estimated price. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Reduces support waste, print time and post-processing. Agents / high volume: prepaid credits or the x402 agent lane.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "layer_height": {
          "type": "number",
          "minimum": 0.04,
          "maximum": 0.6,
          "description": "Explicit layer height mm; overrides `quality`. 0.04 up to the printer's max (0.3-0.4 mm on a 0.4 mm nozzle)."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "optimize_orientation",
    "title": "Optimize 3D-print orientation (least support)"
  },
  {
    "description": "FREE geometry sanity check for an STL/3MF/OBJ/PLY model: bounding box (mm), volume (cm3), triangle count, watertight/manifold flag, fits-on-bed, plus a printable-so-far verdict and overhang/thin-wall heuristics. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Great pre-flight before get_print_quote. (See analyze_3d_model for a general, non-printing framing.)",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "analyze_model",
    "title": "Analyze 3D model geometry"
  },
  {
    "description": "FREE. Slicer-accurate FDM price quote from a real slice (not an estimate): print time, filament grams, and a priced quote (material + machine time + setup, with automatic volume discounts). Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Optionally bring your own pricing (all optional): currency, machine_rate_per_hour, margin, setup_fee, minimum_price, material_cost_per_kg, markup_percent — the response echoes a pricing_basis (default vs custom). Free for personal/interactive use (fair-use limits); high volume / agents use credits or x402.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "quantity": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "description": "Number of parts (1-10000). Volume discounts apply. Default 1."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "layer_height": {
          "type": "number",
          "minimum": 0.04,
          "maximum": 0.6,
          "description": "Explicit layer height mm; overrides `quality`. 0.04 up to the printer's max (0.3-0.4 mm on a 0.4 mm nozzle)."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        },
        "supports": {
          "type": "string",
          "enum": [
            "auto",
            "none",
            "tree"
          ],
          "description": "Support generation style."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "get_print_quote",
    "title": "Get a 3D printing price quote"
  },
  {
    "description": "FREE. Slice the same model across several printers and get a table of print time / filament / cost / fits-on-bed, plus the cheapest and fastest picks. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Fair-use limited (counts as one slice per printer). Perfect for 'which of my printers should I use?'",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "printers": {
          "type": "string",
          "description": "Comma-separated printer ids to compare (max 6), e.g. 'bambu-a1,prusa-mk4,ender3-v3'."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "layer_height": {
          "type": "number",
          "minimum": 0.04,
          "maximum": 0.6,
          "description": "Explicit layer height mm; overrides `quality`. 0.04 up to the printer's max (0.3-0.4 mm on a 0.4 mm nozzle)."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        },
        "supports": {
          "type": "string",
          "enum": [
            "auto",
            "none",
            "tree"
          ],
          "description": "Support generation style."
        },
        "quantity": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "description": "Number of parts (1-10000). Volume discounts apply. Default 1."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "required": [
        "printers"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "compare_printers",
    "title": "Compare printers for a model"
  },
  {
    "description": "FREE. Suggest the best filament(s) for a use case with plain-language reasons, and (by default) a real slice/quote per candidate so you see the time/filament/cost tradeoff. use_case: functional | decorative | outdoor | flexible | high-temp | food-contact-note. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Fair-use limited.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "use_case": {
          "type": "string",
          "enum": [
            "functional",
            "decorative",
            "outdoor",
            "flexible",
            "high-temp",
            "food-contact-note"
          ],
          "description": "What the part is for — drives the material recommendation."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        },
        "quote": {
          "type": "boolean",
          "description": "Also slice/quote each candidate material (default true)."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "required": [
        "use_case"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "recommend_material",
    "title": "Recommend / compare filament materials"
  },
  {
    "description": "FREE. Suggest layer height / infill / walls for a goal (strength | speed | surface | cost) and slice WITH those settings so you see the resulting time / filament / cost. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Fair-use limited.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "goal": {
          "type": "string",
          "enum": [
            "strength",
            "speed",
            "surface",
            "cost"
          ],
          "description": "What to optimise for."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "quantity": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "description": "Number of parts (1-10000). Volume discounts apply. Default 1."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "required": [
        "goal"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "recommend_settings",
    "title": "Recommend slice settings for a goal"
  },
  {
    "description": "FREE. A quick table of print time / filament / cost across several infill %s, so you can trade strength for material/time. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Fair-use limited (one slice per infill value).",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "infills": {
          "type": "string",
          "description": "Comma-separated infill %s (max 6), default '10,15,25,50'."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "quantity": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "description": "Number of parts (1-10000). Volume discounts apply. Default 1."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "whatif_infill",
    "title": "What-if: infill density sweep"
  },
  {
    "description": "FREE. Report the new dimensions / time / filament / cost after scaling a model. target: 'fit-bed' (largest uniform scale that fits the printer), 'percent:<n>' (e.g. percent:150), or 'dim:<axis>:<mm>' (e.g. dim:z:80). Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Dimensions are exact; time/filament are estimated from the volume factor off one real slice. Fair-use limited.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "target": {
          "type": "string",
          "description": "'fit-bed' | 'percent:<n>' | 'dim:<axis>:<mm>' (axis x|y|z)."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        },
        "quantity": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "description": "Number of parts (1-10000). Volume discounts apply. Default 1."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "required": [
        "target"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "scale_advisor",
    "title": "Scale advisor (fit-bed / dimension / percent)"
  },
  {
    "description": "FREE, fast, uncapped. One-shot 'is this printable?': watertight/manifold, wall-thickness estimate, size vs the chosen bed, and a printability verdict with reasons + a one-liner. Geometry-only (no slice). Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "validate_model",
    "title": "Validate model (one-shot go/no-go)"
  },
  {
    "description": "FREE. Break a quote into material vs machine-time vs setup vs margin, in your currency and filament price (bring your own pricing). Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Fair-use limited (one slice).",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "material": {
          "type": "string",
          "description": "Filament/material id (pla, pla-cf, petg, petg-cf, abs, abs-cf, asa, asa-cf, nylon, pc, pet, tpu). Default pla."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        },
        "quality": {
          "type": "string",
          "enum": [
            "draft",
            "standard",
            "fine"
          ],
          "description": "Quality preset: draft 0.28mm | standard 0.20mm | fine 0.12mm layer height."
        },
        "infill_percent": {
          "type": "number",
          "minimum": 0,
          "maximum": 100,
          "description": "Sparse infill density percent (0-100)."
        },
        "quantity": {
          "type": "integer",
          "exclusiveMinimum": 0,
          "description": "Number of parts (1-10000). Volume discounts apply. Default 1."
        },
        "currency": {
          "type": "string",
          "description": "BYO pricing: currency code (USD, EUR, ...). Default USD. Only a label: amounts are NOT converted, so pass your own rates in that currency too."
        },
        "machine_rate_per_hour": {
          "type": "number",
          "description": "BYO pricing: machine time cost/hour."
        },
        "margin": {
          "type": "number",
          "description": "BYO pricing: fractional margin, 0.3 = 30%."
        },
        "setup_fee": {
          "type": "number",
          "description": "BYO pricing: flat setup fee, charged once per job (not per part)."
        },
        "minimum_price": {
          "type": "number",
          "description": "BYO pricing: per-unit price floor, applied after volume discounts."
        },
        "material_cost_per_kg": {
          "type": "number",
          "description": "BYO pricing: override material $/kg."
        },
        "markup_percent": {
          "type": "number",
          "description": "BYO pricing: extra % markup on top of margin."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "cost_breakdown",
    "title": "Cost breakdown (material vs machine vs setup)"
  },
  {
    "description": "FREE general 3D-model analysis — bounding box, volume, triangle count, watertight/manifold, solidity — useful BEYOND 3D printing: game-asset & real-time mesh QC, AR/VR asset optimisation, 3D-marketplace upload validation, engineering sanity checks. Accepts STL/3MF/OBJ/PLY. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. Geometry-only, uncapped.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "model_url": {
          "type": "string",
          "format": "uri",
          "description": "PREFERRED. Public URL to the 3D model. Paste a link: a GitHub blob, Google Drive or Dropbox share link, a direct .stl/.3mf/.obj/.ply/.step URL, or a .zip (first printable model inside is used). Thingiverse/Printables/MakerWorld pages usually block server downloads: download the file yourself and upload it. Local file? Upload once at https://fabtally.com/upload and paste that URL. The server fetches and (if a zip) unpacks it."
        },
        "model_base64": {
          "type": "string",
          "description": "Base64 model bytes — small-file fallback only (roughly <50KB). MCP clients (Claude/ChatGPT Desktop) truncate large inline tool arguments, so a real STL can silently arrive corrupted. For anything bigger use model_url (upload at https://fabtally.com/upload first). Provide `filename` too."
        },
        "filename": {
          "type": "string",
          "description": "File name incl. extension, e.g. 'bracket.stl'. Required with model_base64."
        },
        "printer": {
          "type": "string",
          "description": "Printer id from list_printers (elegoo-centauri-carbon, elegoo-neptune4-max, bambu-a1, bambu-a1-mini, bambu-p1s, bambu-x1c, prusa-mk4, prusa-mini, ender3-v3, creality-k1, creality-k1-max, voron-24-350, anycubic-kobra2). Default elegoo-centauri-carbon."
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    },
    "name": "analyze_3d_model",
    "title": "Analyze a 3D model (general, beyond printing)"
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `slicetally error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class SlicetallyClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).SLICETALLY_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "slicetally", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): SlicetallyClient {
  return new SlicetallyClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new SlicetallyClient(deps).callTool(name, args);
}
