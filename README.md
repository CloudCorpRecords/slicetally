# slicetally

3D-print slicing quotes, DFM checks and material/settings advisors over your own model files. slicetally is a local forwarding client for the hosted MCP service at fabtally.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`list_printers`** — FREE.
- **`check_printability`** — FREE 3D-printing DFM / printability check for an STL/3MF/OBJ/PLY model.
- **`optimize_orientation`** — FREE (personal/interactive; fair-use limited — counts as ~4 slices).
- **`analyze_model`** — FREE geometry sanity check for an STL/3MF/OBJ/PLY model: bounding box (mm), volume (cm3), triangle count, watertight/manifold flag, fits-on-bed, plus a printable-so-far verdict and overhang/thin-wall heuristics.
- **`get_print_quote`** — FREE.
- **`compare_printers`** — FREE. Required: `printers`.
- **`recommend_material`** — FREE. Required: `use_case`.
- **`recommend_settings`** — FREE. Required: `goal`.
- **`whatif_infill`** — FREE.
- **`scale_advisor`** — FREE. Required: `target`.
- **`validate_model`** — FREE, fast, uncapped.
- **`cost_breakdown`** — FREE.
- **`analyze_3d_model`** — FREE general 3D-model analysis — bounding box, volume, triangle count, watertight/manifold, solidity — useful BEYOND 3D printing: game-asset & real-time mesh QC, AR/VR asset optimisation, 3D-marketplace upload validation, engineering sanity checks.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/slicetally mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "slicetally": {
      "command": "npx",
      "args": ["-y", "@reneturcios/slicetally", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/slicetally
docker run --rm ghcr.io/cloudcorprecords/slicetally list_printers '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
slicetally list_printers '{}'
slicetally check_printability '{}'
slicetally --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `SLICETALLY_MCP_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://fabtally.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so slicetally sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `slicetally error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The full captured surface is 13 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
