# Changelog

## 0.1.0 (2026-12-06)

- First release: a forwarding client for the hosted com.fabtally/slicer MCP server (v1.0.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `list_printers`, `check_printability`, `optimize_orientation`, `analyze_model`, `get_print_quote`, `compare_printers`, `recommend_material`, `recommend_settings`, `whatif_infill`, `scale_advisor`, `validate_model`, `cost_breakdown`, `analyze_3d_model` — the full captured surface, 13 of 13 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `slicetally error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.
