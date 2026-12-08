(() => {
  const formatUptime = (totalSeconds) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return [hours, minutes, seconds]
      .map((value) => String(value).padStart(2, '0'))
      .join(':');
  };

  const syncOverview = () => {
    const overviewHolyrics = document.querySelector(
      '[data-overview-holyrics]',
    );

    if (overviewHolyrics) {
      const connected = document.querySelector('[data-holyrics-connected]');
      const authenticated = document.querySelector(
        '[data-holyrics-authenticated]',
      );
      overviewHolyrics.textContent =
        connected && authenticated
          ? `${connected.textContent.trim()} · ${authenticated.textContent.trim()}`
          : 'Consultando...';
    }

    const overviewSpeech = document.querySelector('[data-overview-speech]');

    if (overviewSpeech) {
      const speechState = document.querySelector('[data-speech-state]');
      overviewSpeech.textContent =
        speechState?.textContent.trim() ?? 'Consultando...';
    }
  };

  const getErrorMessage = async (response, fallbackMessage) => {
    try {
      const body = await response.json();

      return typeof body.message === 'string'
        ? body.message
        : fallbackMessage;
    } catch {
      return fallbackMessage;
    }
  };

  const formatCommand = (command) => {
    if (command?.command) {
      command = {
        ...command.command,
        confidence: command.confidence,
      };
    }

    if (!command?.type) {
      return 'Nenhum comando identificado.';
    }

    let reference = '';

    if (command.type === 'BIBLE_REFERENCE') {
      reference = ` · ${command.book}`;

      if (typeof command.chapter === 'number') {
        reference += ` ${command.chapter}`;
      }

      if (typeof command.verse === 'number') {
        reference += `:${command.verse}`;
      }
    }

    if (command.type === 'CHANGE_VERSION') {
      reference = ` · ${command.version}`;
    }
    const confidence =
      typeof command.confidence === 'number'
        ? ` · confiança ${command.confidence}`
        : '';

    return `${command.type}${reference}${confidence}`;
  };

  const intentDecisionLabels = {
    execute: 'Executado',
    ignore: 'Ignorado',
  };

  const intentReasonLabels = {
    explicit_action:
      'Ação explícita, palavra de ativação ou referência direta',
    casual_reference: 'Referência mencionada em contexto casual',
    relative_reference_context: 'Comando relativo dentro de outra frase',
    unknown_or_unsafe: 'Intenção desconhecida ou insegura',
    repeated_reference: 'Confirmado por repetição da mesma referência',
  };

  const formatTranscription = (original, normalized) => {
    if (!original) {
      return 'Nenhuma transcrição processada.';
    }

    if (normalized && normalized !== original) {
      return `"${original}" → normalizado: "${normalized}"`;
    }

    return `"${original}"`;
  };

  const formatDecision = (lastCommand) => {
    if (!lastCommand) {
      return 'Nenhuma decisão registrada.';
    }

    const decision =
      intentDecisionLabels[lastCommand.intentDecision] ??
      lastCommand.intentDecision;
    const reason =
      intentReasonLabels[lastCommand.intentReason] ??
      lastCommand.intentReason;

    return `${decision} — ${reason}`;
  };

  const loadCommandDiagnostics = async () => {
    const transcriptionElement = document.querySelector(
      '[data-command-transcription]',
    );
    const commandElement = document.querySelector(
      '[data-command-identified]',
    );
    const decisionElement = document.querySelector(
      '[data-command-decision]',
    );

    if (!transcriptionElement || !commandElement || !decisionElement) {
      return;
    }

    try {
      const response = await fetch('/api/commands/status', {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const status = await response.json();
      transcriptionElement.textContent = formatTranscription(
        status.lastTranscription,
        status.lastNormalizedTranscription,
      );
      commandElement.textContent = formatCommand(status.lastCommand);
      decisionElement.textContent = formatDecision(status.lastCommand);
    } catch {
      transcriptionElement.textContent =
        'Não foi possível consultar o diagnóstico.';
      commandElement.textContent =
        'Não foi possível consultar o diagnóstico.';
      decisionElement.textContent =
        'Não foi possível consultar a decisão.';
    }
  };

  const loadNavigationDiagnostics = async () => {
    const statusElement = document.querySelector('[data-navigation-status]');

    if (!statusElement) {
      return;
    }

    try {
      const response = await fetch('/api/bible/navigation/status', {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const status = await response.json();
      const reference =
        status.currentReference ?? 'Nenhuma referência selecionada';
      const appliedCommand = status.lastAppliedCommand
        ? ` · último comando: ${formatCommand(status.lastAppliedCommand)}`
        : '';

      statusElement.textContent = `${reference}${appliedCommand}`;
    } catch {
      statusElement.textContent =
        'Não foi possível consultar a navegação.';
    }
  };

  const loadProjectionDiagnostics = async () => {
    const statusElement = document.querySelector(
      '[data-projection-status]',
    );

    if (!statusElement) {
      return;
    }

    try {
      const response = await fetch(
        '/api/holyrics/bible-projection/status',
        { headers: { Accept: 'application/json' } },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const status = await response.json();

      if (!status) {
        statusElement.textContent = 'Nenhum envio realizado.';
        return;
      }

      const labels = {
        holyrics: 'Enviado ao Holyrics',
        'local-only': 'Somente local',
        failed: 'Falha no envio',
      };
      const error = status.error ? ` · erro: ${status.error}` : '';

      statusElement.textContent =
        `${labels[status.delivery] ?? status.delivery}: ` +
        `${status.reference} (${status.version})${error}`;
    } catch {
      statusElement.textContent =
        'Não foi possível consultar o último envio.';
    }
  };

  const loadStatus = async () => {
    const stateElement = document.querySelector('[data-system-state]');
    const urlElement = document.querySelector('[data-system-url]');
    const ipElement = document.querySelector('[data-system-ip]');
    const uptimeElement = document.querySelector('[data-system-uptime]');
    const messageElement = document.querySelector('[data-system-message]');

    if (
      !stateElement ||
      !urlElement ||
      !ipElement ||
      !uptimeElement ||
      !messageElement
    ) {
      return;
    }

    try {
      const response = await fetch('/api/system/status', {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const status = await response.json();

      stateElement.textContent = 'Online';
      stateElement.classList.add('status-badge--online');
      urlElement.textContent = status.localUrl;
      ipElement.textContent = status.localIp;
      uptimeElement.textContent = formatUptime(status.uptimeSeconds);
      messageElement.textContent = status.networkAvailable
        ? 'O servidor está disponível para dispositivos na mesma rede local.'
        : 'Não foi possível detectar a rede local. O acesso está limitado a este computador.';
    } catch {
      stateElement.textContent = 'Indisponível';
      stateElement.classList.add('status-badge--error');
      urlElement.textContent = 'Não disponível';
      ipElement.textContent = 'Não disponível';
      uptimeElement.textContent = 'Não disponível';
      messageElement.textContent =
        'Não foi possível consultar o estado do servidor.';
    }
  };

  const initializeSettingsForm = async () => {
    const form = document.querySelector('[data-settings-form]');
    const stateElement = document.querySelector('[data-settings-state]');
    const feedbackElement = document.querySelector(
      '[data-settings-feedback]',
    );
    const submitButton = document.querySelector('[data-settings-submit]');
    const testButton = document.querySelector('[data-holyrics-test]');
    const connectionResult = document.querySelector(
      '[data-holyrics-result]',
    );
    const tokenState = document.querySelector(
      '[data-holyrics-token-state]',
    );
    const apiKeyState = document.querySelector(
      '[data-holyrics-api-key-state]',
    );
    const localFields = [
      ...document.querySelectorAll('[data-holyrics-local-field]'),
    ];
    const webFields = [
      ...document.querySelectorAll('[data-holyrics-web-field]'),
    ];
    const connectedState = document.querySelector(
      '[data-holyrics-connected]',
    );
    const authenticatedState = document.querySelector(
      '[data-holyrics-authenticated]',
    );
    const versionState = document.querySelector(
      '[data-holyrics-version]',
    );
    const permissionsState = document.querySelector(
      '[data-holyrics-permissions]',
    );
    const modelPathInput = document.querySelector(
      '[data-model-path-input]',
    );
    const modelPathStatus = document.querySelector(
      '[data-model-path-status]',
    );
    const microphoneSelect = document.querySelector(
      '[data-microphone-select]',
    );
    const fields = [...document.querySelectorAll('[data-settings-field]')];

    if (
      !form ||
      !stateElement ||
      !feedbackElement ||
      !submitButton ||
      !testButton ||
      !connectionResult ||
      !tokenState ||
      !connectedState ||
      !authenticatedState ||
      !versionState ||
      !permissionsState ||
      !modelPathInput ||
      !modelPathStatus ||
      !microphoneSelect
    ) {
      return;
    }

    const setBusy = (busy) => {
      submitButton.disabled = busy;
      testButton.disabled = busy;
      fields.forEach((field) => {
        field.disabled = busy;
      });
    };

    const setState = (label, modifier) => {
      stateElement.textContent = label;
      stateElement.classList.remove(
        'status-badge--online',
        'status-badge--error',
      );

      if (modifier) {
        stateElement.classList.add(modifier);
      }
    };

    const setModelPathStatus = (status) => {
      modelPathStatus.classList.remove(
        'model-path-status--valid',
        'model-path-status--invalid',
      );

      if (!status?.configured) {
        modelPathStatus.textContent =
          'Nenhum diretório de modelo configurado.';
        return;
      }

      modelPathStatus.textContent = status.valid
        ? `✓ ${status.message}`
        : `✗ ${status.message}`;
      modelPathStatus.classList.add(
        status.valid
          ? 'model-path-status--valid'
          : 'model-path-status--invalid',
      );
    };

    const getConnectionMode = () =>
      form.elements.holyricsConnectionMode.value === 'web'
        ? 'web'
        : 'local';

    const updateConnectionModeFields = () => {
      const isWeb = getConnectionMode() === 'web';

      localFields.forEach((field) => {
        field.hidden = isWeb;
      });
      webFields.forEach((field) => {
        field.hidden = !isWeb;
      });

      connectionResult.textContent = isWeb
        ? 'Salve API key e token antes de validar a conexão web.'
        : 'Salve host, porta e token antes de validar a conexão local.';
    };

    const updateSpeechEngineFields = () => {
      document.querySelector('[data-vosk-field]').hidden =
        form.elements.speechEngine.value !== 'vosk';
    };

    const fillForm = (settings) => {
      form.elements.holyricsConnectionMode.value =
        settings.holyricsConnectionMode ?? 'local';
      form.elements.holyricsHost.value = settings.holyricsHost ?? '';
      form.elements.holyricsPort.value = settings.holyricsPort ?? '';
      form.elements.holyricsApiKey.value = '';
      form.elements.holyricsApiToken.value = '';
      form.elements.removeHolyricsApiKey.checked = false;
      form.elements.removeHolyricsApiToken.checked = false;
      form.elements.language.value = settings.language ?? 'pt-BR';
      form.elements.voiceActivationWord.value =
        settings.voiceActivationWord ?? '';
      const microphone = settings.microphone ?? '';

      if (
        microphone &&
        ![...microphoneSelect.options].some(
          (option) => option.value === microphone,
        )
      ) {
        microphoneSelect.add(
          new Option(`${microphone} (indisponível)`, microphone),
        );
      }

      form.elements.microphone.value = microphone;
      form.elements.speechEngine.value = settings.speechEngine ?? 'vosk';
      updateSpeechEngineFields();
      form.elements.voskModelPath.value = settings.voskModelPath ?? '';
      form.elements.speechAutoStart.checked =
        settings.speechAutoStart ?? false;
      tokenState.textContent = settings.holyricsApiTokenConfigured
        ? 'Um token está salvo. Deixe o campo vazio para mantê-lo.'
        : 'Nenhum token está salvo.';
      apiKeyState.textContent = settings.holyricsApiKeyConfigured
        ? 'Uma API key está salva. Deixe o campo vazio para mantê-la.'
        : 'Nenhuma API key está salva.';
      updateConnectionModeFields();
      setModelPathStatus(settings.voskModelPathStatus);
    };

    const loadMicrophones = async () => {
      try {
        const response = await fetch('/api/speech/microphones', {
          headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const microphones = await response.json();
        microphoneSelect.replaceChildren(
          new Option('Selecione um microfone', ''),
          ...microphones.map(
            (microphone) =>
              new Option(
                microphone.isDefault
                  ? `${microphone.name} — padrão`
                  : microphone.name,
                microphone.id,
              ),
          ),
        );
      } catch {
        microphoneSelect.replaceChildren(
          new Option('Não foi possível listar os microfones', ''),
        );
      }
    };

    const resetHolyricsStatus = () => {
      connectedState.textContent = 'Não testada';
      authenticatedState.textContent = 'Não testada';
      versionState.textContent = 'Não disponível';
      permissionsState.textContent = 'Não disponíveis';
      syncOverview();
    };

    const resetConnectionResult = () => {
      connectionResult.textContent =
        'Configurações alteradas. Salve antes de testar.';
      connectionResult.classList.remove(
        'connection-result--success',
        'connection-result--error',
      );
      resetHolyricsStatus();
    };

    try {
      setBusy(true);
      await loadMicrophones();

      const response = await fetch('/api/settings', {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      fillForm(await response.json());
      setState('Carregado', 'status-badge--online');
      feedbackElement.textContent = 'Configurações locais carregadas.';
    } catch {
      setState('Erro', 'status-badge--error');
      feedbackElement.textContent =
        'Não foi possível carregar as configurações locais.';
      feedbackElement.classList.add('form-feedback--error');
    } finally {
      setBusy(false);
      syncOverview();
    }

    fields.forEach((field) => {
      field.addEventListener('input', resetConnectionResult);
    });

    form.elements.holyricsConnectionMode.addEventListener('change', () => {
      resetConnectionResult();
      updateConnectionModeFields();
    });

    form.elements.speechEngine.addEventListener(
      'change',
      updateSpeechEngineFields,
    );

    modelPathInput.addEventListener('input', () => {
      modelPathStatus.textContent =
        'Salve as configurações para verificar este caminho.';
      modelPathStatus.classList.remove(
        'model-path-status--valid',
        'model-path-status--invalid',
      );
    });

    const buildSettingsPayload = () => {
      const portValue = form.elements.holyricsPort.value.trim();
      const payload = {
        holyricsConnectionMode: getConnectionMode(),
        holyricsHost: form.elements.holyricsHost.value,
        holyricsPort: portValue ? Number(portValue) : null,
        language: form.elements.language.value,
        voiceActivationWord: form.elements.voiceActivationWord.value.trim(),
        microphone: form.elements.microphone.value,
        speechEngine: form.elements.speechEngine.value,
        voskModelPath: form.elements.voskModelPath.value,
        speechAutoStart: form.elements.speechAutoStart.checked,
      };
      const apiKeyValue = form.elements.holyricsApiKey.value.trim();
      const tokenValue = form.elements.holyricsApiToken.value.trim();

      if (apiKeyValue) {
        payload.holyricsApiKey = apiKeyValue;
      } else if (form.elements.removeHolyricsApiKey.checked) {
        payload.holyricsApiKey = null;
      }

      if (tokenValue) {
        payload.holyricsApiToken = tokenValue;
      } else if (form.elements.removeHolyricsApiToken.checked) {
        payload.holyricsApiToken = null;
      }

      return payload;
    };

    const saveSettings = async () => {
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildSettingsPayload()),
      });

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(
            response,
            'Não foi possível salvar as configurações.',
          ),
        );
      }

      const settings = await response.json();
      fillForm(settings);

      return settings;
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      feedbackElement.classList.remove('form-feedback--error');
      feedbackElement.textContent = 'Salvando configurações...';
      setState('Salvando');
      setBusy(true);

      try {
        await saveSettings();
        setState('Salvo', 'status-badge--online');
        feedbackElement.textContent =
          'Configurações salvas neste computador.';
        connectionResult.textContent =
          'Configurações salvas. A API ainda não foi validada.';
        connectionResult.classList.remove(
          'connection-result--success',
          'connection-result--error',
        );
        resetHolyricsStatus();
      } catch (error) {
        setState('Erro', 'status-badge--error');
        feedbackElement.textContent =
          error instanceof Error
            ? error.message
            : 'Não foi possível salvar as configurações.';
        feedbackElement.classList.add('form-feedback--error');
      } finally {
        setBusy(false);
      }
    });

    testButton.addEventListener('click', async () => {
      setBusy(true);
      connectionResult.textContent =
        getConnectionMode() === 'web'
          ? 'Salvando e validando conexão web, token, versão e permissões...'
          : 'Salvando e validando conexão local, token, versão e permissões...';
      connectionResult.classList.remove(
        'connection-result--success',
        'connection-result--error',
      );
      feedbackElement.classList.remove('form-feedback--error');

      try {
        await saveSettings();
        setState('Salvo', 'status-badge--online');
        feedbackElement.textContent =
          'Configurações salvas antes da validação.';

        const response = await fetch('/api/holyrics/test-connection', {
          method: 'POST',
          headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
          throw new Error(
            await getErrorMessage(
              response,
              'Não foi possível acessar o Holyrics.',
            ),
          );
        }

        const result = await response.json();
        connectedState.textContent = result.connected
          ? 'Conectado'
          : 'Indisponível';
        authenticatedState.textContent = result.authenticated
          ? 'Autenticado'
          : 'Não autenticado';
        versionState.textContent = result.version ?? 'Não disponível';
        permissionsState.textContent = result.permissions?.length
          ? result.permissions.join(', ')
          : 'Nenhuma permissão informada';
        connectionResult.textContent =
          `${result.message} Validação concluída em ${result.latencyMs} ms.`;
        connectionResult.classList.add('connection-result--success');
      } catch (error) {
        connectedState.textContent = 'Falha';
        authenticatedState.textContent = 'Falha';
        versionState.textContent = 'Não disponível';
        permissionsState.textContent = 'Não disponíveis';
        connectionResult.textContent =
          error instanceof Error
            ? error.message
            : 'Não foi possível acessar o Holyrics.';
        connectionResult.classList.add('connection-result--error');
      } finally {
        setBusy(false);
        syncOverview();
      }
    });
  };

  let reloadBibleVersions = async () => {};

  const initializeBibleVersions = async () => {
    const list = document.querySelector('[data-bible-versions-list]');
    const state = document.querySelector('[data-bible-versions-state]');
    const save = document.querySelector('[data-bible-versions-save]');
    const feedback = document.querySelector('[data-bible-versions-feedback]');

    if (!list || !state || !save || !feedback) {
      return;
    }

    const render = (response) => {
      const visible = new Set(response.items.map(({ id }) => id));

      list.replaceChildren(
        ...response.available.map((version) => {
          const label = document.createElement('label');
          const input = document.createElement('input');
          const text = document.createElement('span');

          label.className = 'checkbox-field';
          input.type = 'checkbox';
          input.value = version.id;
          input.checked = visible.has(version.id);
          input.disabled = response.fallback;
          text.textContent = `${version.abbreviation} · ${version.name}`;
          label.append(input, text);

          return label;
        }),
      );
      save.disabled = response.fallback;
      state.textContent = response.fallback ? 'Lista padrão' : 'Do Holyrics';
      feedback.classList.remove('form-feedback--error');
      feedback.textContent = response.warning ?? '';
    };

    const showError = (message) => {
      feedback.classList.add('form-feedback--error');
      feedback.textContent = message;
    };

    reloadBibleVersions = async () => {
      try {
        const response = await fetch('/api/bible/versions');

        if (!response.ok) {
          throw new Error();
        }

        render(await response.json());
      } catch {
        showError('Não foi possível carregar as versões.');
      }
    };

    save.addEventListener('click', async () => {
      const versionIds = [...list.querySelectorAll('input:checked')].map(
        ({ value }) => value,
      );
      const response = await fetch('/api/bible/versions/visible', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionIds }),
      });

      if (!response.ok) {
        showError(
          await getErrorMessage(
            response,
            'Não foi possível salvar as versões.',
          ),
        );
        return;
      }

      render(await response.json());
      feedback.textContent = 'Versões salvas.';
    });

    await reloadBibleVersions();
  };

  const initializeSpeechPanel = async () => {
    const stateElement = document.querySelector('[data-speech-state]');
    const providerElement = document.querySelector(
      '[data-speech-provider]',
    );
    const modelElement = document.querySelector('[data-speech-model]');
    const microphoneElement = document.querySelector(
      '[data-speech-microphone]',
    );
    const autoStartElement = document.querySelector(
      '[data-speech-auto-start]',
    );
    const transcriptionElement = document.querySelector(
      '[data-speech-transcription]',
    );
    const feedbackElement = document.querySelector(
      '[data-speech-feedback]',
    );
    const startButton = document.querySelector('[data-speech-start]');
    const stopButton = document.querySelector('[data-speech-stop]');

    if (
      !stateElement ||
      !providerElement ||
      !modelElement ||
      !microphoneElement ||
      !autoStartElement ||
      !transcriptionElement ||
      !feedbackElement ||
      !startButton ||
      !stopButton
    ) {
      return;
    }

    const stateLabels = {
      idle: 'Parado',
      initializing: 'Inicializando',
      ready: 'Pronto',
      starting: 'Iniciando',
      listening: 'Ativo',
      stopped: 'Parado',
      error: 'Erro',
    };

    const renderStatus = (status) => {
      stateElement.textContent =
        stateLabels[status.state] ?? status.state ?? 'Indisponível';
      stateElement.classList.toggle(
        'status-badge--online',
        status.state === 'ready' || status.state === 'listening',
      );
      stateElement.classList.toggle(
        'status-badge--error',
        status.state === 'error',
      );
      providerElement.textContent = status.provider ?? 'Vosk';
      modelElement.textContent = status.modelLoaded
        ? status.modelName
        : 'Não carregado';
      microphoneElement.textContent =
        status.microphone ?? 'Não configurado';
      autoStartElement.textContent = status.autoStart
        ? 'Ativada'
        : 'Desativada';
      feedbackElement.textContent = status.message;
      feedbackElement.classList.toggle(
        'connection-result--error',
        status.state === 'error',
      );
      feedbackElement.classList.toggle(
        'connection-result--success',
        status.state === 'ready' || status.state === 'listening',
      );
      startButton.disabled =
        status.state === 'initializing' ||
        status.state === 'starting' ||
        status.state === 'listening';
      stopButton.disabled = status.state !== 'listening';

      if (status.lastTranscription?.text) {
        transcriptionElement.textContent =
          `"${status.lastTranscription.text}"` +
          (status.lastTranscription.final ? '' : ' (parcial)');
      }

      syncOverview();
    };

    const requestAction = async (action) => {
      startButton.disabled = true;
      stopButton.disabled = true;
      feedbackElement.classList.remove(
        'connection-result--success',
        'connection-result--error',
      );
      feedbackElement.textContent =
        action === 'start'
          ? 'Inicializando modelo e captura...'
          : 'Parando captura...';

      try {
        const response = await fetch(`/api/speech/${action}`, {
          method: 'POST',
          headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
          throw new Error(
            await getErrorMessage(
              response,
              'Não foi possível alterar a captura de voz.',
            ),
          );
        }

        renderStatus(await response.json());
      } catch (error) {
        stateElement.textContent = 'Erro';
        stateElement.classList.remove('status-badge--online');
        stateElement.classList.add('status-badge--error');
        feedbackElement.textContent =
          error instanceof Error
            ? error.message
            : 'Não foi possível alterar a captura de voz.';
        feedbackElement.classList.add('connection-result--error');
        startButton.disabled = false;
        syncOverview();
      }
    };

    startButton.addEventListener('click', () => {
      void requestAction('start');
    });
    stopButton.addEventListener('click', () => {
      void requestAction('stop');
    });

    try {
      const response = await fetch('/api/speech/status', {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      renderStatus(await response.json());
    } catch {
      renderStatus({
        state: 'error',
        provider: 'vosk',
        modelLoaded: false,
        microphone: null,
        autoStart: false,
        message: 'Não foi possível consultar o Speech Provider.',
      });
    }
  };

  const initializeCommandDiagnostics = async () => {
    await loadCommandDiagnostics();
  };

  const initializeRealtime = () => {
    const statusElement = document.querySelector(
      '[data-realtime-status]',
    );
    const lastEventElement = document.querySelector(
      '[data-realtime-last-event]',
    );

    if (
      !statusElement ||
      !lastEventElement ||
      !window.RealtimeClient
    ) {
      return;
    }

    const setRealtimeStatus = (status) => {
      const labels = {
        connecting: 'Conectando',
        connected: 'Conectado',
        disconnected: 'Desconectado',
        error: 'Erro',
      };

      statusElement.textContent = labels[status] ?? status;
      statusElement.classList.toggle(
        'realtime-status--online',
        status === 'connected',
      );
      statusElement.classList.toggle(
        'realtime-status--error',
        status === 'disconnected' || status === 'error',
      );
    };

    const updateHolyricsStatus = (event) => {
      const connectedElement = document.querySelector(
        '[data-holyrics-connected]',
      );
      const authenticatedElement = document.querySelector(
        '[data-holyrics-authenticated]',
      );
      const versionElement = document.querySelector(
        '[data-holyrics-version]',
      );
      const resultElement = document.querySelector(
        '[data-holyrics-result]',
      );

      if (
        !connectedElement ||
        !authenticatedElement ||
        !versionElement ||
        !resultElement
      ) {
        return;
      }

      if (event.type === 'HOLYRICS_CONNECTED') {
        connectedElement.textContent = 'Conectado';
        authenticatedElement.textContent = 'Autenticado';
        versionElement.textContent = event.payload.version;
        resultElement.textContent =
          'Outro cliente confirmou a conexão autenticada com o Holyrics.';
        resultElement.classList.remove('connection-result--error');
        resultElement.classList.add('connection-result--success');
      }

      if (event.type === 'HOLYRICS_DISCONNECTED') {
        connectedElement.textContent = 'Falha';
        authenticatedElement.textContent = 'Falha';
        versionElement.textContent = 'Não disponível';
        resultElement.textContent = event.payload.reason;
        resultElement.classList.remove('connection-result--success');
        resultElement.classList.add('connection-result--error');
      }
    };

    window.RealtimeClient.connect({
      onStatus: setRealtimeStatus,
      onEvent: (event) => {
        const eventTime = new Date(event.occurredAt).toLocaleTimeString(
          'pt-BR',
        );
        lastEventElement.textContent = `${event.type} às ${eventTime}`;
        updateHolyricsStatus(event);

        if (event.type === 'TRANSCRIPTION_RECEIVED') {
          const transcription = document.querySelector(
            '[data-speech-transcription]',
          );
          const commandTranscription = document.querySelector(
            '[data-command-transcription]',
          );

          if (transcription) {
            transcription.textContent =
              `"${event.payload.text}"` +
              (event.payload.final ? '' : ' (parcial)');
          }
          if (commandTranscription && event.payload.final) {
            commandTranscription.textContent =
              `"${event.payload.text}"`;
          }
        }

        if (event.type === 'SETTINGS_UPDATED') {
          void reloadBibleVersions();
        }

        if (event.type === 'COMMAND_IDENTIFIED') {
          void loadCommandDiagnostics();
        }

        if (
          event.type === 'BIBLE_CHANGED' ||
          event.type === 'BIBLE_VERSION_CHANGED'
        ) {
          void loadNavigationDiagnostics();
          void loadProjectionDiagnostics();
        }

        if (
          event.type === 'SYSTEM_ERROR' &&
          event.payload.source === 'holyrics-bible-projection'
        ) {
          void loadProjectionDiagnostics();
        }

        if (event.type === 'SPEECH_STARTED') {
          const speechState = document.querySelector(
            '[data-speech-state]',
          );
          const speechModel = document.querySelector(
            '[data-speech-model]',
          );
          const speechMicrophone = document.querySelector(
            '[data-speech-microphone]',
          );
          const speechFeedback = document.querySelector(
            '[data-speech-feedback]',
          );

          if (speechState) {
            speechState.textContent = 'Ativo';
            speechState.classList.remove('status-badge--error');
            speechState.classList.add('status-badge--online');
          }
          if (speechModel) {
            speechModel.textContent = event.payload.model;
          }
          if (speechMicrophone) {
            speechMicrophone.textContent = event.payload.microphone;
          }
          if (speechFeedback) {
            speechFeedback.textContent =
              'Captura e transcrição em andamento.';
            speechFeedback.classList.remove('connection-result--error');
            speechFeedback.classList.add('connection-result--success');
          }
        }

        if (event.type === 'SPEECH_STOPPED') {
          const speechState = document.querySelector(
            '[data-speech-state]',
          );
          const speechFeedback = document.querySelector(
            '[data-speech-feedback]',
          );

          if (speechState) {
            speechState.textContent = 'Parado';
            speechState.classList.remove(
              'status-badge--online',
              'status-badge--error',
            );
          }
          if (speechFeedback) {
            speechFeedback.textContent =
              event.payload.reason === 'capture-error'
                ? 'A captura foi interrompida por uma falha.'
                : 'Captura parada.';
          }
        }

        if (
          event.type === 'SYSTEM_ERROR' &&
          event.payload.source === 'speech'
        ) {
          const speechFeedback = document.querySelector(
            '[data-speech-feedback]',
          );

          if (speechFeedback) {
            speechFeedback.textContent = event.payload.message;
            speechFeedback.classList.add('connection-result--error');
          }
        }

        if (event.type === 'SETTINGS_UPDATED') {
          const tokenState = document.querySelector(
            '[data-holyrics-token-state]',
          );
          const apiKeyState = document.querySelector(
            '[data-holyrics-api-key-state]',
          );
          const feedback = document.querySelector(
            '[data-settings-feedback]',
          );

          if (tokenState) {
            tokenState.textContent =
              event.payload.holyricsApiTokenConfigured
                ? 'Um token está salvo. Deixe o campo vazio para mantê-lo.'
                : 'Nenhum token está salvo.';
          }

          if (apiKeyState) {
            apiKeyState.textContent =
              event.payload.holyricsApiKeyConfigured
                ? 'Uma API key está salva. Deixe o campo vazio para mantê-la.'
                : 'Nenhuma API key está salva.';
          }

          if (feedback) {
            feedback.textContent =
              'Configurações atualizadas em um cliente conectado.';
          }

          const autoStart = document.querySelector(
            '[data-speech-auto-start]',
          );

          if (autoStart) {
            autoStart.textContent = event.payload.speechAutoStart
              ? 'Ativada'
              : 'Desativada';
          }
        }

        syncOverview();
      },
    });
  };

  void loadStatus();
  void initializeSettingsForm();
  void initializeSpeechPanel();
  void initializeBibleVersions();
  void initializeCommandDiagnostics();
  void loadNavigationDiagnostics();
  void loadProjectionDiagnostics();
  initializeRealtime();
})();
