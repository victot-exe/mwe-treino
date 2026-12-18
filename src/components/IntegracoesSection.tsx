import { GoogleDriveIntegrationCard } from "@/src/components/GoogleDriveIntegrationCard";
import { IntegrationBadgeVariant, IntegrationCard } from "@/src/components/IntegrationCard";
import { useAlert } from "@/src/context/AlertContext";
import { useTheme } from "@/src/context/ThemeContext";
import { getSessoesPendentesHealthConnect } from "@/src/database/historicoRepository";
import {
  abrirConfiguracoesHealthConnect,
  abrirPlayStoreHealthConnect,
  ativarHealthConnect,
  desativarHealthConnect,
  getHealthConnectStatus,
  HealthConnectStatus,
  sincronizarHistoricoPendente,
} from "@/src/services/healthConnectService";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

function formatarDataSync(iso: string | null): string {
  if (!iso) return "Ainda não sincronizado";
  try {
    const data = new Date(iso);
    const dia = data.getDate().toString().padStart(2, "0");
    const mes = (data.getMonth() + 1).toString().padStart(2, "0");
    const ano = data.getFullYear();
    const hora = data.getHours().toString().padStart(2, "0");
    const min = data.getMinutes().toString().padStart(2, "0");
    return `${dia}/${mes}/${ano} às ${hora}:${min}`;
  } catch {
    return iso;
  }
}

export function IntegracoesSection() {
  const { colors } = useTheme();
  const { showAlert, showCustomAlert } = useAlert();

  const [status, setStatus] = useState<HealthConnectStatus>({
    availability: "unavailable",
    enabled: false,
    hasPermission: false,
    lastSyncAt: null,
  });
  const [pendentesCount, setPendentesCount] = useState(0);
  const [carregandoStatus, setCarregandoStatus] = useState(true);
  const [alterandoToggle, setAlterandoToggle] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);

  const atualizarEstado = useCallback(async () => {
    try {
      const [hcStatus, pendentes] = await Promise.all([
        getHealthConnectStatus(),
        getSessoesPendentesHealthConnect(),
      ]);
      setStatus(hcStatus);
      setPendentesCount(pendentes.length);
    } catch (error) {
      console.warn("Erro ao carregar status das integrações:", error);
    } finally {
      setCarregandoStatus(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      atualizarEstado();
    }, [atualizarEstado])
  );

  // Atualiza status quando o usuário volta das configurações do Android Health Connect
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        atualizarEstado();
      }
    });
    return () => sub.remove();
  }, [atualizarEstado]);

  const handleToggleHealthConnect = async (ativar: boolean) => {
    if (alterandoToggle) return;
    setAlterandoToggle(true);

    try {
      if (!ativar) {
        await desativarHealthConnect();
        await atualizarEstado();
        return;
      }

      const resultado = await ativarHealthConnect();
      await atualizarEstado();

      if (resultado.ok) {
        showAlert(
          "Health Connect ativado",
          "Seus próximos treinos concluídos serão registrados automaticamente no Android Health Connect.",
          "success"
        );
        return;
      }

      if (resultado.reason === "provider_update_required") {
        showCustomAlert({
          title: "Atualização necessária",
          message:
            resultado.message ||
            "Instale ou atualize o Health Connect na Play Store para continuar.",
          type: "warning",
          buttons: [
            { text: "Agora não", style: "cancel" },
            {
              text: "Abrir Play Store",
              style: "default",
              onPress: () => {
                void abrirPlayStoreHealthConnect();
              },
            },
          ],
        });
        return;
      }

      if (resultado.reason === "permission_denied") {
        showCustomAlert({
          title: "Permissão necessária",
          message:
            "Para enviar seus treinos, conceda permissão de gravação de exercícios ao MWE Treino no Health Connect.",
          type: "warning",
          buttons: [
            { text: "Fechar", style: "cancel" },
            {
              text: "Abrir Health Connect",
              style: "default",
              onPress: () => {
                void abrirConfiguracoesHealthConnect();
              },
            },
          ],
        });
        return;
      }

      showAlert(
        "Health Connect indisponível",
        resultado.message ||
          "Não foi possível ativar o Health Connect neste aparelho.",
        "info"
      );
    } finally {
      setAlterandoToggle(false);
    }
  };

  const handleSincronizarHistorico = async () => {
    if (sincronizando) return;
    setSincronizando(true);

    try {
      const resultado = await sincronizarHistoricoPendente();
      await atualizarEstado();

      if (resultado.total === 0) {
        showAlert(
          "Tudo sincronizado",
          "Todos os seus treinos do histórico já foram enviados ao Health Connect.",
          "info"
        );
        return;
      }

      if (resultado.falhas === 0) {
        showAlert(
          "Sincronização concluída",
          `${resultado.sincronizados} ${
            resultado.sincronizados === 1 ? "treino foi enviado" : "treinos foram enviados"
          } para o Health Connect.`,
          "success"
        );
      } else {
        showAlert(
          "Sincronização parcial",
          `${resultado.sincronizados} enviado(s) e ${resultado.falhas} falha(s). Verifique se a permissão está ativa no Health Connect.`,
          "warning"
        );
      }
    } catch (error) {
      console.warn("Erro ao sincronizar histórico:", error);
      showAlert(
        "Erro na sincronização",
        "Não foi possível sincronizar o histórico com o Health Connect.",
        "error"
      );
    } finally {
      setSincronizando(false);
    }
  };

  const getBadgeInfo = (): { text: string; variant: IntegrationBadgeVariant } => {
    if (carregandoStatus) {
      return { text: "Verificando...", variant: "neutral" };
    }
    if (status.availability === "unsupported_platform") {
      return { text: "Apenas Android", variant: "neutral" };
    }
    if (status.availability === "native_module_missing") {
      return { text: "Requer APK", variant: "neutral" };
    }
    if (status.availability === "provider_update_required") {
      return { text: "Atualizar app", variant: "warning" };
    }
    if (status.availability === "unavailable") {
      return { text: "Indisponível", variant: "neutral" };
    }
    if (status.enabled && status.hasPermission) {
      return { text: "Conectado", variant: "success" };
    }
    if (status.enabled && !status.hasPermission) {
      return { text: "Sem permissão", variant: "warning" };
    }
    return { text: "Desativado", variant: "neutral" };
  };

  const badge = getBadgeInfo();
  const isAvailable = status.availability === "available";
  const isConnected = isAvailable && status.enabled && status.hasPermission;
  const needsRepermission = isAvailable && status.enabled && !status.hasPermission;

  return (
    <View>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Ionicons name="link-outline" size={22} color={colors.accent} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Integrações
          </Text>
        </View>
        <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
          Conecte serviços externos de forma opcional para sincronizar seus treinos
        </Text>
      </View>

      <View style={styles.cardsContainer}>
        <IntegrationCard
          title="Health Connect"
          description="Registra automaticamente seus treinos concluídos de musculação no ecossistema de saúde do Android (Google Fit, Samsung Health e outros)."
          icon={
            <MaterialCommunityIcons
              name="heart-pulse"
              size={22}
              color={isConnected ? colors.success : colors.primary}
            />
          }
          badgeText={badge.text}
          badgeVariant={badge.variant}
          enabled={status.enabled && isAvailable}
          onToggle={handleToggleHealthConnect}
          toggleDisabled={carregandoStatus || alterandoToggle}
          loading={carregandoStatus || alterandoToggle}
        >
          {status.availability === "provider_update_required" ? (
            <TouchableOpacity
              onPress={() => void abrirPlayStoreHealthConnect()}
              activeOpacity={0.75}
              style={[
                styles.actionButton,
                {
                  backgroundColor: colors.warningLight,
                  borderColor: colors.warning,
                },
              ]}
            >
              <Ionicons name="logo-google-playstore" size={16} color={colors.warning} />
              <Text style={[styles.actionButtonText, { color: colors.warning }]}>
                Instalar / Atualizar Health Connect
              </Text>
            </TouchableOpacity>
          ) : null}

          {needsRepermission ? (
            <View style={styles.warningBox}>
              <Text style={[styles.metaText, { color: colors.warning }]}>
                A permissão de gravação foi revogada no Android. Conceda novamente para retomar o envio dos treinos.
              </Text>
              <TouchableOpacity
                onPress={() => void handleToggleHealthConnect(true)}
                activeOpacity={0.75}
                style={[
                  styles.actionButton,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
                ]}
              >
                <Ionicons name="shield-checkmark-outline" size={16} color="#fff" />
                <Text style={[styles.actionButtonText, { color: "#fff" }]}>
                  Conceder permissão novamente
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {isConnected ? (
            <View style={styles.connectedDetails}>
              <View style={styles.metaRow}>
                <Ionicons
                  name="sync-outline"
                  size={14}
                  color={colors.textSecondary}
                />
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                  Última sincronização: {formatarDataSync(status.lastSyncAt)}
                </Text>
              </View>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  onPress={handleSincronizarHistorico}
                  disabled={sincronizando}
                  activeOpacity={0.75}
                  style={[
                    styles.actionButton,
                    styles.actionButtonFlex,
                    {
                      backgroundColor: colors.cardSecondary,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                >
                  {sincronizando ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons
                      name="cloud-upload-outline"
                      size={16}
                      color={colors.primary}
                    />
                  )}
                  <Text style={[styles.actionButtonText, { color: colors.text }]}>
                    {pendentesCount > 0
                      ? `Sincronizar histórico (${pendentesCount})`
                      : "Histórico sincronizado"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => void abrirConfiguracoesHealthConnect()}
                  activeOpacity={0.75}
                  style={[
                    styles.iconOnlyButton,
                    {
                      backgroundColor: colors.cardSecondary,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                  accessibilityLabel="Abrir configurações do Health Connect"
                >
                  <Ionicons
                    name="settings-outline"
                    size={18}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {status.availability === "native_module_missing" ? (
            <Text style={[styles.metaText, { color: colors.textMuted }]}>
              Disponível somente em build nativo Android (APK / Development Build).
            </Text>
          ) : null}
        </IntegrationCard>

        <GoogleDriveIntegrationCard />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    marginBottom: 16,
    marginTop: 8,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
  },
  cardsContainer: {
    gap: 12,
    marginBottom: 24,
  },
  connectedDetails: {
    gap: 10,
  },
  warningBox: {
    gap: 10,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    fontSize: 12,
    lineHeight: 17,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionButtonFlex: {
    flex: 1,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  iconOnlyButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
