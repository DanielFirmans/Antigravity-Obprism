/**
 * patches/account_mcp_manager/mcp-modal.js
 * Custom MCP Server Manager modal (Local stdio, Remote serverUrl + headers, Raw mcp_config.json).
 */
var MCP_BACKDROP_ID = 'ag-ext-mcp-backdrop';

function splitCommandArgs(str) {
  var trimmed = String(str || '').trim();
  if (!trimmed) return [];
  if (trimmed.charAt(0) === '[' && trimmed.charAt(trimmed.length - 1) === ']') {
    try {
      var parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map(function (item) { return String(item); });
      }
    } catch (e) {}
  }
  var lines = trimmed.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  if (lines.length > 1) {
    return lines;
  }
  var out = [];
  var cur = '';
  var quote = null;
  for (var i = 0; i < trimmed.length; i++) {
    var ch = trimmed.charAt(i);
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && i + 1 < trimmed.length && (trimmed.charAt(i + 1) === quote || trimmed.charAt(i + 1) === '\\')) {
        i++;
        cur += trimmed.charAt(i);
      } else {
        cur += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur.length > 0) {
        out.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

function parseKeyValueLines(str, colonPreferred) {
  var obj = {};
  var lines = String(str || '').split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line.charAt(0) === '#') continue;
    var sepIdx = -1;
    if (colonPreferred) {
      sepIdx = line.indexOf(':');
      if (sepIdx === -1) sepIdx = line.indexOf('=');
    } else {
      sepIdx = line.indexOf('=');
    }
    if (sepIdx <= 0) {
      return {
        error: 'Invalid line #' + (i + 1) + ' ("' + line + '"). Expected ' + (colonPreferred ? 'Header: Value' : 'KEY=VALUE') + '.',
      };
    }
    var k = line.slice(0, sepIdx).trim();
    var v = line.slice(sepIdx + 1).trim();
    if (!k) {
      return { error: 'Empty key on line #' + (i + 1) };
    }
    obj[k] = v;
  }
  return { obj: obj };
}

function formatKeyValueLines(obj, sep) {
  if (!obj || typeof obj !== 'object') return '';
  var keys = Object.keys(obj);
  var out = [];
  for (var i = 0; i < keys.length; i++) {
    out.push(keys[i] + sep + String(obj[keys[i]]));
  }
  return out.join('\n');
}

function closeMcpModal() {
  closeActionMenu();
  if (typeof document === 'undefined') return;
  var existing = document.getElementById(MCP_BACKDROP_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function openMcpModal(initialTab) {
  if (typeof document === 'undefined' || !document.body) return;
  ensureStyles();
  closeMcpModal();

  var activeTab = (initialTab === 'remote' || initialTab === 'raw') ? initialTab : 'local';
  var bannerMsg = '';
  var bannerKind = 'info';
  var busy = false;
  var editingOriginalName = null;

  var localState = { name: '', command: 'npx', args: '', env: '' };
  var remoteState = { name: '', url: '', headers: '' };
  var rawDraft = '';

  var readRes = readMcpConfig();
  var configData = (readRes && readRes.ok && readRes.config && typeof readRes.config === 'object')
    ? readRes.config
    : { mcpServers: {} };
  if (!configData.mcpServers || typeof configData.mcpServers !== 'object') {
    configData.mcpServers = {};
  }
  var configPath = (readRes && readRes.path) || '~/.gemini/config/mcp_config.json';
  rawDraft = JSON.stringify(configData, null, 2);
  if (readRes && !readRes.ok) {
    bannerMsg = readRes.error || 'Could not load mcp_config.json';
    bannerKind = 'error';
  }

  var backdrop = domEl('div', {
    id: MCP_BACKDROP_ID,
    className: 'ag-ext-backdrop',
    'data-testid': 'ag-ext-mcp-modal',
    onClick: function (ev) {
      if (!busy && ev && ev.target === backdrop) {
        closeMcpModal();
      }
    },
  });

  var modal = domEl('div', { className: 'ag-ext-modal' });
  var body = domEl('div', { className: 'ag-ext-modal-body' });
  var footer = domEl('div', { className: 'ag-ext-modal-footer' });

  var header = domEl('div', { className: 'ag-ext-modal-header' }, [
    domEl('div', null, [
      domEl('h3', { className: 'ag-ext-modal-title', textContent: 'Custom MCP Servers' }),
      domEl('p', {
        className: 'ag-ext-modal-sub',
        textContent: 'Configure local stdio, remote HTTP/SSE, or raw mcp_config.json.',
      }),
    ]),
    domEl('button', {
      type: 'button',
      className: 'ag-ext-btn',
      textContent: 'Close',
      onClick: function () {
        if (!busy) closeMcpModal();
      },
    }),
  ]);

  modal.appendChild(header);
  modal.appendChild(body);
  modal.appendChild(footer);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  function reloadFromDisk() {
    var latest = readMcpConfig();
    if (latest && latest.ok && latest.config) {
      configData = latest.config;
      if (!configData.mcpServers || typeof configData.mcpServers !== 'object') {
        configData.mcpServers = {};
      }
      if (latest.path) configPath = latest.path;
      rawDraft = JSON.stringify(configData, null, 2);
    }
  }

  function persistConfig(nextConfig, serverName) {
    busy = true;
    bannerMsg = 'Saving mcp_config.json and refreshing MCP servers...';
    bannerKind = 'info';
    render();

    var saveRes = saveMcpConfig(JSON.stringify(nextConfig, null, 2));
    if (!saveRes || !saveRes.ok) {
      busy = false;
      bannerMsg = (saveRes && saveRes.error) || 'Failed to save mcp_config.json';
      bannerKind = 'error';
      render();
      return;
    }

    reloadFromDisk();
    refreshMcpServers(serverName).then(function (refRes) {
      busy = false;
      if (refRes && refRes.ok) {
        bannerMsg = serverName
          ? 'Saved "' + serverName + '" and refreshed MCP servers.'
          : 'Saved mcp_config.json and refreshed MCP servers.';
        bannerKind = 'success';
      } else {
        bannerMsg = 'Saved to disk, but live MCP refresh reported: ' + ((refRes && refRes.error) || 'not ready');
        bannerKind = 'success';
      }
      render();
    });
  }

  function populateEdit(serverName, entry) {
    editingOriginalName = serverName;
    if (entry && entry.serverUrl) {
      activeTab = 'remote';
      remoteState = {
        name: serverName,
        url: String(entry.serverUrl || ''),
        headers: formatKeyValueLines(entry.headers, ': '),
      };
    } else {
      activeTab = 'local';
      var args = Array.isArray(entry && entry.args) ? entry.args : [];
      localState = {
        name: serverName,
        command: String((entry && entry.command) || ''),
        args: args.length > 1 ? args.join('\n') : args.join(' '),
        env: formatKeyValueLines(entry && entry.env, '='),
      };
    }
    bannerMsg = 'Editing "' + serverName + '". Save to update.';
    bannerKind = 'info';
    render();
  }

  function renderServerRow(servers, name, listWrap) {
    var entry = servers[name] || {};
    var isRemote = Boolean(entry.serverUrl);
    var isDisabled = Boolean(entry.disabled);
    var preview = isRemote
      ? String(entry.serverUrl || '')
      : [entry.command || ''].concat(Array.isArray(entry.args) ? entry.args : []).join(' ').trim();

    var menuBtn = domEl('button', {
      type: 'button',
      className: 'ag-ext-menu-trigger',
      'data-testid': 'ag-ext-mcp-menu-btn',
      'data-server-name': name,
      'aria-label': 'Server actions',
      disabled: busy,
      onClick: function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') {
          ev.stopPropagation();
        }
        var items = [
          {
            label: isDisabled ? 'Enable' : 'Disable',
            testId: 'ag-ext-mcp-toggle',
            disabled: busy,
            onClick: function () {
              var cloned = JSON.parse(JSON.stringify(configData));
              if (cloned.mcpServers && cloned.mcpServers[name]) {
                if (isDisabled) delete cloned.mcpServers[name].disabled;
                else cloned.mcpServers[name].disabled = true;
                persistConfig(cloned, name);
              }
            },
          },
          {
            label: 'Edit',
            testId: 'ag-ext-mcp-edit',
            disabled: busy,
            onClick: function () {
              populateEdit(name, entry);
            },
          },
          {
            label: 'Delete',
            confirmLabel: 'Confirm Delete',
            kind: 'danger',
            testId: 'ag-ext-mcp-delete',
            disabled: busy,
            onClick: function () {
              var cloned = JSON.parse(JSON.stringify(configData));
              if (cloned.mcpServers) delete cloned.mcpServers[name];
              if (editingOriginalName === name) editingOriginalName = null;
              persistConfig(cloned, name);
            },
          },
        ];
        openActionMenu(menuBtn, items, body);
      },
    }, [makeDotsIcon()]);

    var row = domEl('div', {
      className: 'ag-ext-row-nowrap',
      style: 'padding-top:6px;border-top:1px solid var(--ag-ext-border);',
    }, [
      domEl('div', { className: 'ag-ext-meta' }, [
        domEl('div', { className: 'ag-ext-email', textContent: name }),
        domEl('div', { className: 'ag-ext-pills' }, [
          domEl('span', { className: 'ag-ext-pill', textContent: isRemote ? 'Remote' : 'Local' }),
          isDisabled ? domEl('span', { className: 'ag-ext-pill', textContent: 'Disabled' }) : null,
        ]),
        preview ? domEl('div', { className: 'ag-ext-sub', textContent: preview }) : null,
      ]),
      menuBtn,
    ]);
    listWrap.appendChild(row);
  }

  function renderServerList() {
    var servers = (configData && configData.mcpServers) || {};
    var names = Object.keys(servers);
    if (names.length === 0) return;

    var listWrap = domEl('div', { className: 'ag-ext-card' }, [
      domEl('div', { className: 'ag-ext-label', textContent: 'Configured Custom Servers (' + names.length + ')' }),
    ]);

    for (var i = 0; i < names.length; i++) {
      renderServerRow(servers, names[i], listWrap);
    }
    body.appendChild(listWrap);
  }

  function render() {
    closeActionMenu();
    clearChildren(body);
    clearChildren(footer);

    body.appendChild(domEl('div', { className: 'ag-ext-tabs' }, [
      domEl('button', {
        type: 'button',
        className: 'ag-ext-tab',
        'data-active': activeTab === 'local' ? '1' : '0',
        'data-testid': 'ag-ext-mcp-tab-local',
        textContent: 'Local (stdio)',
        onClick: function () { activeTab = 'local'; render(); },
      }),
      domEl('button', {
        type: 'button',
        className: 'ag-ext-tab',
        'data-active': activeTab === 'remote' ? '1' : '0',
        'data-testid': 'ag-ext-mcp-tab-remote',
        textContent: 'Remote (URL)',
        onClick: function () { activeTab = 'remote'; render(); },
      }),
      domEl('button', {
        type: 'button',
        className: 'ag-ext-tab',
        'data-active': activeTab === 'raw' ? '1' : '0',
        'data-testid': 'ag-ext-mcp-tab-raw',
        textContent: 'Raw JSON',
        onClick: function () { activeTab = 'raw'; render(); },
      }),
    ]));

    if (bannerMsg) {
      body.appendChild(domEl('div', {
        className: 'ag-ext-banner',
        'data-kind': bannerKind,
        textContent: bannerMsg,
      }));
    }

    if (activeTab !== 'raw') {
      renderServerList();
    }

    if (activeTab === 'local') {
      var nameIn = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-name',
        placeholder: 'e.g. filesystem',
        value: localState.name,
        onInput: function () { localState.name = nameIn.value; },
      });
      var cmdIn = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-cmd',
        placeholder: 'e.g. npx',
        value: localState.command,
        onInput: function () { localState.command = cmdIn.value; },
      });
      var argsIn = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-args',
        placeholder: '-y @modelcontextprotocol/server-filesystem /storage/emulated/0\n(or one argument per line)',
        value: localState.args,
        onInput: function () { localState.args = argsIn.value; },
      });
      argsIn.value = localState.args;
      var envIn = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-env',
        placeholder: 'API_KEY=your_value\nANOTHER_VAR=value',
        value: localState.env,
        onInput: function () { localState.env = envIn.value; },
      });
      envIn.value = localState.env;

      var cmdChips = ['npx', 'node', 'python', 'uvx'].map(function (c) {
        return domEl('button', {
          type: 'button',
          className: 'ag-ext-chip',
          textContent: c,
          onClick: function () {
            localState.command = c;
            cmdIn.value = c;
          },
        });
      });

      body.appendChild(domEl('div', { className: 'ag-ext-card' }, [
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Server Name' }),
          nameIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Command' }),
          cmdIn,
          domEl('div', { className: 'ag-ext-chips' }, cmdChips),
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Arguments' }),
          argsIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Environment Variables (optional)' }),
          envIn,
        ]),
      ]));

      footer.appendChild(domEl('button', {
        type: 'button',
        className: 'ag-ext-btn ag-ext-btn-primary',
        'data-testid': 'ag-ext-mcp-save-local',
        disabled: busy,
        textContent: 'Save & Connect',
        onClick: function () {
          localState.name = String(nameIn.value || '');
          localState.command = String(cmdIn.value || '');
          localState.args = String(argsIn.value || '');
          localState.env = String(envIn.value || '');
          var sName = localState.name.trim();
          var sCmd = localState.command.trim();
          if (!sName) {
            bannerMsg = 'Server Name is required.';
            bannerKind = 'error';
            render();
            return;
          }
          if (!sCmd) {
            bannerMsg = 'Command is required for Local MCP servers.';
            bannerKind = 'error';
            render();
            return;
          }
          var envParsed = parseKeyValueLines(envIn.value, false);
          if (envParsed.error) {
            bannerMsg = envParsed.error;
            bannerKind = 'error';
            render();
            return;
          }
          var next = JSON.parse(JSON.stringify(configData));
          if (!next.mcpServers || typeof next.mcpServers !== 'object') next.mcpServers = {};
          var preserved = (editingOriginalName && next.mcpServers[editingOriginalName]) || next.mcpServers[sName] || {};
          if (editingOriginalName && editingOriginalName !== sName) {
            delete next.mcpServers[editingOriginalName];
          }
          var entry = { command: sCmd };
          var parsedArgs = splitCommandArgs(argsIn.value);
          if (parsedArgs.length > 0) entry.args = parsedArgs;
          if (Object.keys(envParsed.obj).length > 0) entry.env = envParsed.obj;
          if (Array.isArray(preserved.disabledTools) && preserved.disabledTools.length > 0) {
            entry.disabledTools = preserved.disabledTools;
          }
          if (preserved.disabled) entry.disabled = true;
          next.mcpServers[sName] = entry;
          editingOriginalName = sName;
          persistConfig(next, sName);
        },
      }));
    } else if (activeTab === 'remote') {
      var rNameIn = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-remote-name',
        placeholder: 'e.g. context7',
        value: remoteState.name,
        onInput: function () { remoteState.name = rNameIn.value; },
      });
      var rUrlIn = domEl('input', {
        type: 'url',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-url',
        placeholder: 'https://mcp.example.com/mcp',
        value: remoteState.url,
        onInput: function () { remoteState.url = rUrlIn.value; },
      });
      var rHeadIn = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-headers',
        placeholder: 'Authorization: Bearer your_token\nX-Custom-Header: value',
        value: remoteState.headers,
        onInput: function () { remoteState.headers = rHeadIn.value; },
      });
      rHeadIn.value = remoteState.headers;

      body.appendChild(domEl('div', { className: 'ag-ext-card' }, [
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Server Name' }),
          rNameIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Server URL (HTTP / SSE)' }),
          rUrlIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'HTTP Headers (optional)' }),
          rHeadIn,
        ]),
      ]));

      footer.appendChild(domEl('button', {
        type: 'button',
        className: 'ag-ext-btn ag-ext-btn-primary',
        'data-testid': 'ag-ext-mcp-save-remote',
        disabled: busy,
        textContent: 'Save & Connect',
        onClick: function () {
          remoteState.name = String(rNameIn.value || '');
          remoteState.url = String(rUrlIn.value || '');
          remoteState.headers = String(rHeadIn.value || '');
          var sName = remoteState.name.trim();
          var sUrl = remoteState.url.trim();
          if (!sName) {
            bannerMsg = 'Server Name is required.';
            bannerKind = 'error';
            render();
            return;
          }
          if (!/^https?:\/\/\S+/i.test(sUrl)) {
            bannerMsg = 'Server URL must start with http:// or https://';
            bannerKind = 'error';
            render();
            return;
          }
          var headParsed = parseKeyValueLines(rHeadIn.value, true);
          if (headParsed.error) {
            bannerMsg = headParsed.error;
            bannerKind = 'error';
            render();
            return;
          }
          var next = JSON.parse(JSON.stringify(configData));
          if (!next.mcpServers || typeof next.mcpServers !== 'object') next.mcpServers = {};
          var preserved = (editingOriginalName && next.mcpServers[editingOriginalName]) || next.mcpServers[sName] || {};
          if (editingOriginalName && editingOriginalName !== sName) {
            delete next.mcpServers[editingOriginalName];
          }
          var entry = { serverUrl: sUrl };
          if (Object.keys(headParsed.obj).length > 0) entry.headers = headParsed.obj;
          if (Array.isArray(preserved.disabledTools) && preserved.disabledTools.length > 0) {
            entry.disabledTools = preserved.disabledTools;
          }
          if (preserved.disabled) entry.disabled = true;
          next.mcpServers[sName] = entry;
          editingOriginalName = sName;
          persistConfig(next, sName);
        },
      }));
    } else {
      var rawBox = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-raw',
        style: 'min-height: 220px;',
        value: rawDraft,
        onInput: function () { rawDraft = rawBox.value; },
      });
      rawBox.value = rawDraft;

      body.appendChild(domEl('div', { className: 'ag-ext-sub', textContent: 'File: ' + configPath }));
      body.appendChild(rawBox);

      footer.appendChild(domEl('div', { className: 'ag-ext-actions' }, [
        domEl('button', {
          type: 'button',
          className: 'ag-ext-btn',
          disabled: busy,
          textContent: 'Format JSON',
          onClick: function () {
            rawDraft = rawBox.value;
            try {
              var parsed = JSON.parse(rawBox.value);
              rawDraft = JSON.stringify(parsed, null, 2);
              rawBox.value = rawDraft;
              bannerMsg = '';
              render();
            } catch (e) {
              bannerMsg = 'Invalid JSON: ' + (e && e.message ? e.message : String(e));
              bannerKind = 'error';
              render();
            }
          },
        }),
        domEl('button', {
          type: 'button',
          className: 'ag-ext-btn ag-ext-btn-primary',
          'data-testid': 'ag-ext-mcp-save-raw',
          disabled: busy,
          textContent: 'Save & Refresh MCP',
          onClick: function () {
            rawDraft = rawBox.value;
            try {
              var parsed = JSON.parse(rawBox.value);
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                bannerMsg = 'Root JSON value must be an object.';
                bannerKind = 'error';
                render();
                return;
              }
              if (!parsed.mcpServers) parsed.mcpServers = {};
              rawDraft = JSON.stringify(parsed, null, 2);
              persistConfig(parsed, '');
            } catch (e) {
              bannerMsg = 'Invalid JSON: ' + (e && e.message ? e.message : String(e));
              bannerKind = 'error';
              render();
            }
          },
        }),
      ]));
    }

    footer.appendChild(domEl('span', {
      className: 'ag-ext-sub',
      textContent: Object.keys((configData && configData.mcpServers) || {}).length + ' server(s)',
    }));
  }

  render();
}
