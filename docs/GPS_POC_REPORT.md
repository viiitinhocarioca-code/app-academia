# PoC Técnica — Geolocalização e Áudio em Segundo Plano (PWA vs Capacitor)

> Referente à Seção 20 (*GPS e Rastreamento*) e Seção 24 (*Audio Cues*) da Fase 1. Este documento registra critérios objetivos e limitações reais observadas nas especificações de plataforma, **sem declarar suporte universal sem validação física em dispositivos**.

## 1. Limites Reais da PWA Pura (`navigator.geolocation.watchPosition`)
| Cenário | Android (Chrome PWA) | iOS (Safari / PWA Tela de Início) | Impacto no ApexFit |
| :--- | :--- | :--- | :--- |
| **App em primeiro plano / tela ativa** | Funciona com `enableHighAccuracy: true` (intervalo típico ~1–3s). | Funciona quando permissão "Durante o uso" está concedida. | Operacional com `Wake Lock API` quando suportada. |
| **Tela bloqueada ou troca de app** | Pode suspender após alguns minutos por otimização agressiva de bateria (*Doze Mode*). | **Suspende quase imediatamente** o JS e `watchPosition` em segundo plano. | Não garante gravação contínua de rota outdoor com tela bloqueada no iOS apenas em PWA web. |
| **Áudio (`window.speechSynthesis`) em segundo plano** | Costuma parar quando a aba/PWA vai para segundo plano. | **Interrompido pelo iOS** ao bloquear tela ou trocar de app. | Orientações por voz funcionam com tela ativa/desbloqueada; fones Bluetooth com tela bloqueada exigem camada nativa. |

## 2. Mitigações Implementadas Já na Base Atual
1. **Cronômetro independente de rede e suspensão:** baseado em timestamps persistidos no PostgreSQL e cálculo real de diferença (`startedAt`, `pausedAt`, `accumulatedPauseSec`), recuperando o tempo total ao reabrir o app.
2. **Detecção explícita de perda de sinal (`PARTIAL_GPS_GAP`):** lacunas superiores a `maxGpsGapSeconds` (20s) não fabricam distância nem percurso e excluem a sessão parcial dos recordes pessoais.
3. **Filtro de ruído determinístico:** descarta leituras com precisão > 35m, saltos > 12.5 m/s, timestamps regressivos e jitter estacionário.
4. **Degradação segura:** caso `geolocation` falhe ou seja bloqueado no iOS/Android, o atleta conclui e registra distância/tempo sem perder a sessão.
5. **Corrida na esteira desacoplada:** nunca solicita nem grava GPS, mantendo velocidade e inclinação manuais.

## 3. Recomendação Arquitetural (Reaproveitando Frontend React/Next via Capacitor)
Não há justificativa técnica para reescrever o frontend em Flutter/React Native agora. A evolução recomendada para rastreamento **contínuo com tela bloqueada e fones Bluetooth** é encapsular a PWA em **Capacitor** mantendo 100% dos módulos `src/modules/running/*`:
- **Plugin nativo alvo:** `@capacitor-community/background-geolocation` (usa `ForegroundService` + Notificação persistente no Android e `CLLocationManager` com `allowsBackgroundLocationUpdates = true` no iOS).
- **Ponte limpa:** o callback nativo alimenta diretamente a mesma função pura `ingestGpsSample(state, sample)` de `src/modules/running/gps-engine.ts`.
- **Áudio em segundo plano:** `AVAudioSessionCategoryPlayback` (iOS) / TTS nativo Capacitor mantendo reprodução em fones Bluetooth sem pausar música.

## 4. Critérios Mensuráveis para Validação Física em Dispositivos Reais
- Erro máximo de distância total comparado a rota aferida de 5 km: `<= 2%` em campo aberto.
- Auto-Pause deve acionar entre `5s` e `7s` após parada em semáforo e retomar em `<= 8m` ou velocidade `>= 0.9 m/s`.
- Consumo de bateria com tela bloqueada em 60 min de corrida via Capacitor: referência `< 10%/h`.
- Teste físico pendente antes da liberação ampla outdoor em segundo plano: Android (Chrome + APK Capacitor) e iPhone (Safari PWA + IPA Capacitor com tela bloqueada por 15+ min e fones Bluetooth).
