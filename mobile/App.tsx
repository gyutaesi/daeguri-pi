import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CampinkProvider, useCampink } from './src/context/CampinkContext';
import { subscribeNotificationResponses } from './src/services/pushNotifications';
import { TopBar } from './src/components/TopBar';
import { VehicleHero } from './src/components/VehicleHero';
import { QuickControlsRow } from './src/components/QuickControlsRow';
import { QuickControlsModal } from './src/components/QuickControlsModal';
import { DetailSection, FlatMenuList } from './src/components/FlatMenuList';
import { ClimateDetailPane } from './src/components/details/ClimateDetailPane';
import { PowerDetailPane } from './src/components/details/PowerDetailPane';
import { SecurityDetailPane } from './src/components/details/SecurityDetailPane';
import { SystemDetailPane } from './src/components/details/SystemDetailPane';
import { SettingsModal, SettingsTab } from './src/components/SettingsModal';
import { AppSettingsModal } from './src/components/AppSettingsModal';
import { NotificationCenterModal } from './src/components/NotificationCenterModal';
import { HeroPhotosModal } from './src/components/HeroPhotosModal';
import { OnboardingScreen } from './src/components/OnboardingScreen';
import { ConfirmDialog } from './src/components/ui/ConfirmDialog';
import { COLORS, FOLD_BREAKPOINT, RADIUS, SPACING } from './src/theme/tokens';
import { PreviewMode } from './src/types/ha';
import { AlertSection } from './src/types/alerts';
import { hasAnyClimateFeature, hasAnySecurityFeature } from './src/utils/entityResolver';

const DashboardScreen: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const {
    initialized,
    needsOnboarding,
    features,
    entityOverrides,
    toast,
    appPrefs,
    scrollLocked,
    runControllerSync,
    enterDemoModeProfile,
    confirmDialog,
    dismissConfirmDialog,
  } = useCampink();
  const [refreshing, setRefreshing] = useState(false);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('auto');
  const [selectedSection, setSelectedSection] = useState<DetailSection>(appPrefs.defaultSection);
  const [foldedDetail, setFoldedDetail] = useState<DetailSection | null>(null);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);
  const [haSettingsOpen, setHaSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('connection');
  const [settingsOpenScanner, setSettingsOpenScanner] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickEditorOpen, setQuickEditorOpen] = useState(false);
  const [heroPhotosOpen, setHeroPhotosOpen] = useState(false);
  const [pendingMediaPath, setPendingMediaPath] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSection(appPrefs.defaultSection);
  }, [appPrefs.defaultSection]);

  // Ensure selectedSection stays valid when optional features are toggled off
  useEffect(() => {
    const climateEnabled = hasAnyClimateFeature(features, entityOverrides);
    const securityEnabled = hasAnySecurityFeature(features);
    if (selectedSection === 'climate' && !climateEnabled) {
      setSelectedSection('power');
    } else if (selectedSection === 'security' && !securityEnabled) {
      setSelectedSection('power');
    }
    if (foldedDetail === 'climate' && !climateEnabled) setFoldedDetail(null);
    if (foldedDetail === 'security' && !securityEnabled) setFoldedDetail(null);
  }, [entityOverrides, features, foldedDetail, selectedSection]);

  const isUnfolded =
    previewMode === 'unfolded'
      ? true
      : previewMode === 'folded'
      ? false
      : width >= FOLD_BREAKPOINT;

  // Compact the unfolded left hub vertically when the viewport is short (e.g. Fold8 unfolded)
  // so the whole home column fits without a slight vertical scroll.
  const unfoldedDensity: 'normal' | 'compact' | 'dense' =
    height <= 712 ? 'dense' : height < 850 ? 'compact' : 'normal';

  // Handle HA push notification deep links: daeguri://security?media=/local/cctv/...
  const handleDeepLink = useCallback(
    (url: string | null | undefined) => {
      if (!url) return;
      try {
        const lower = url.toLowerCase();
        if (lower.includes('security') || lower.includes('cctv')) {
          setSelectedSection('security');
          if (!isUnfolded) setFoldedDetail('security');
          const match = url.match(/[?&]media=([^&]+)/i);
          if (match && match[1]) {
            setPendingMediaPath(decodeURIComponent(match[1]));
          }
        } else if (lower.includes('climate')) {
          setSelectedSection('climate');
          if (!isUnfolded) setFoldedDetail('climate');
        } else if (lower.includes('power')) {
          setSelectedSection('power');
          if (!isUnfolded) setFoldedDetail('power');
        } else if (lower.includes('system')) {
          setSelectedSection('system');
          if (!isUnfolded) setFoldedDetail('system');
        }
      } catch {
        // Ignore malformed deep links
      }
    },
    [isUnfolded]
  );

  useEffect(() => {
    Linking.getInitialURL().then(handleDeepLink).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));
    return () => sub.remove();
  }, [handleDeepLink]);

  // Open target section when the user taps a Daeguri OS push notification
  useEffect(() => {
    if (Platform.OS === 'web') return;
    return subscribeNotificationResponses(handleDeepLink);
  }, [handleDeepLink]);

  // Support Android OS back gesture/button when inside a folded detail screen
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isUnfolded && foldedDetail !== null) {
        setFoldedDetail(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isUnfolded, foldedDetail]);

  const isForcedFoldedOnWide = Platform.OS === 'web' && previewMode === 'folded' && width >= FOLD_BREAKPOINT;

  const handleSelectSection = (section: DetailSection) => {
    setSelectedSection(section);
    if (!isUnfolded) {
      setFoldedDetail(section);
    }
  };

  const openConnectionSettings = (tab: SettingsTab = 'connection', openScanner = false) => {
    setAppSettingsOpen(false);
    setSettingsInitialTab(tab);
    setSettingsOpenScanner(openScanner);
    setHaSettingsOpen(true);
  };

  const handleOpenAlertSection = (section: AlertSection) => {
    handleSelectSection(section);
  };

  const renderDetailPane = (section: DetailSection, onBack?: () => void) => {
    switch (section) {
      case 'climate':
        return <ClimateDetailPane onBack={onBack} />;
      case 'power':
        return <PowerDetailPane onBack={onBack} />;
      case 'security':
        if (!initialized) {
    return (
      <SafeAreaView style={[styles.safeArea, { paddingTop: topSafeInset }]} edges={['left', 'right', 'bottom']}>
        <StatusBar style="light" />
      </SafeAreaView>
    );
  }

  if (needsOnboarding) {
    return (
      <SafeAreaView style={[styles.safeArea, { paddingTop: topSafeInset }]} edges={['left', 'right', 'bottom']}>
        <StatusBar style="light" />
        <OnboardingScreen
          onScanQr={() => openConnectionSettings('provisioning', true)}
          onPasteJson={() => openConnectionSettings('provisioning', false)}
          onManualSetup={() => openConnectionSettings('connection', false)}
          onStartDemo={() => void enterDemoModeProfile()}
        />
        <SettingsModal
          visible={haSettingsOpen}
          onClose={() => {
            setHaSettingsOpen(false);
            setSettingsOpenScanner(false);
          }}
          initialTab={settingsInitialTab}
          initialOpenScanner={settingsOpenScanner}
        />
      </SafeAreaView>
    );
  }

  return (
          <SecurityDetailPane
            onBack={onBack}
            initialMediaPath={pendingMediaPath}
            onClearInitialMedia={() => setPendingMediaPath(null)}
          />
        );
      case 'system':
        return <SystemDetailPane onOpenSettings={() => setHaSettingsOpen(true)} onBack={onBack} />;
    }
  };

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await runControllerSync();
    } finally {
      setTimeout(() => setRefreshing(false), 350);
    }
  }, [refreshing, runControllerSync]);

  const topSafeInset =
    Platform.OS === 'android'
      ? Math.max(insets.top, RNStatusBar.currentHeight ?? 0)
      : insets.top;

  const makeRefreshControl = () => (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={handleRefresh}
      tintColor={COLORS.textSecondary}
      colors={[COLORS.ok]}
      progressBackgroundColor={COLORS.surface}
    />
  );

  if (!initialized) {
    return (
      <SafeAreaView style={[styles.safeArea, { paddingTop: topSafeInset }]} edges={['left', 'right', 'bottom']}>
        <StatusBar style="light" />
      </SafeAreaView>
    );
  }

  if (needsOnboarding) {
    return (
      <SafeAreaView style={[styles.safeArea, { paddingTop: topSafeInset }]} edges={['left', 'right', 'bottom']}>
        <StatusBar style="light" />
        <OnboardingScreen
          onScanQr={() => openConnectionSettings('provisioning', true)}
          onPasteJson={() => openConnectionSettings('provisioning', false)}
          onManualSetup={() => openConnectionSettings('connection', false)}
          onStartDemo={() => void enterDemoModeProfile()}
        />
        <SettingsModal
          visible={haSettingsOpen}
          onClose={() => {
            setHaSettingsOpen(false);
            setSettingsOpenScanner(false);
          }}
          initialTab={settingsInitialTab}
          initialOpenScanner={settingsOpenScanner}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { paddingTop: topSafeInset }]}
      edges={['left', 'right', 'bottom']}
    >
      <StatusBar style="light" />

      {Platform.OS === 'web' && (
        <TopBar
          previewMode={previewMode}
          onChangePreviewMode={(mode) => {
            setPreviewMode(mode);
            if (mode === 'folded') setFoldedDetail(null);
          }}
          onOpenSettings={() => setAppSettingsOpen(true)}
          onOpenConnection={() => openConnectionSettings('connection', false)}
          effectiveUnfolded={isUnfolded}
        />
      )}

      {isUnfolded ? (
        <View style={styles.unfoldedOuter}>
          <View style={[styles.canvas, styles.canvasUnfolded, styles.twoColRow]}>
            {/* Left Master Hub: Spacious layout with smooth scroll & pull-to-refresh */}
            <ScrollView
              style={styles.leftCol}
              contentContainerStyle={[
                styles.leftPaneScrollContent,
                unfoldedDensity === 'compact' && styles.leftPaneScrollContentCompact,
                unfoldedDensity === 'dense' && styles.leftPaneScrollContentDense,
              ]}
              showsVerticalScrollIndicator={false}
              scrollEnabled={!scrollLocked}
              refreshControl={makeRefreshControl()}
            >
              <VehicleHero
                density={unfoldedDensity}
                isUnfolded={true}
                onOpenSettings={() => setAppSettingsOpen(true)}
                onOpenNotifications={() => setNotificationsOpen(true)}
                onOpenConnection={() => openConnectionSettings('connection', false)}
                onOpenHeroPhotos={() => setHeroPhotosOpen(true)}
                onOpenClimate={() => handleSelectSection('climate')}
              />
              <View style={styles.leftControlGroup}>
                <QuickControlsRow
                  density={unfoldedDensity}
                  onOpenEditor={() => setQuickEditorOpen(true)}
                />
                <FlatMenuList
                  activeSection={selectedSection}
                  isUnfolded={true}
                  density={unfoldedDensity}
                  topMargin={
                    unfoldedDensity === 'dense' ? 10 : unfoldedDensity === 'compact' ? 12 : 16
                  }
                  onSelectSection={handleSelectSection}
                />
              </View>
            </ScrollView>

            <View style={styles.colDivider} />

            {/* Right Detail Pane: Scrolls independently */}
            <ScrollView
              style={styles.rightCol}
              contentContainerStyle={styles.paneScrollContent}
              showsVerticalScrollIndicator={false}
              scrollEnabled={!scrollLocked}
              refreshControl={makeRefreshControl()}
            >
              {renderDetailPane(selectedSection)}
            </ScrollView>
          </View>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            foldedDetail ? styles.scrollContentFoldedDetail : styles.scrollContentFoldedHome,
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!scrollLocked}
          refreshControl={makeRefreshControl()}
        >
          <View
            style={[
              styles.canvas,
              !foldedDetail && styles.canvasHomeGrow,
              isForcedFoldedOnWide ? styles.canvasFolded : undefined,
              isForcedFoldedOnWide && styles.foldedPreviewFrame,
            ]}
          >
            {foldedDetail ? (
              <View style={styles.singleCol}>
                {renderDetailPane(foldedDetail, () => setFoldedDetail(null))}
              </View>
            ) : (
              <View style={styles.homeColumn}>
                <VehicleHero
                  isUnfolded={false}
                  topInset={0}
                  onOpenSettings={() => setAppSettingsOpen(true)}
                  onOpenNotifications={() => setNotificationsOpen(true)}
                  onOpenConnection={() => openConnectionSettings('connection', false)}
                  onOpenHeroPhotos={() => setHeroPhotosOpen(true)}
                  onOpenClimate={() => handleSelectSection('climate')}
                />
                <View style={styles.homeLowerPadded}>
                  <QuickControlsRow onOpenEditor={() => setQuickEditorOpen(true)} />
                  <FlatMenuList
                    activeSection={null}
                    isUnfolded={false}
                    onSelectSection={handleSelectSection}
                  />
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {toast && (
        <View style={styles.toastWrap} pointerEvents="none">
          <View style={styles.toastPill}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      )}

      <AppSettingsModal
        visible={appSettingsOpen}
        onClose={() => setAppSettingsOpen(false)}
        onOpenQuickEditor={() => setQuickEditorOpen(true)}
        onOpenConnection={openConnectionSettings}
        onOpenHeroPhotos={() => setHeroPhotosOpen(true)}
      />
      <SettingsModal
        visible={haSettingsOpen}
        onClose={() => {
          setHaSettingsOpen(false);
          setSettingsOpenScanner(false);
        }}
        initialTab={settingsInitialTab}
        initialOpenScanner={settingsOpenScanner}
      />
      <NotificationCenterModal
        visible={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onOpenSection={handleOpenAlertSection}
      />
      <ConfirmDialog
        visible={confirmDialog !== null}
        title={confirmDialog?.title ?? ''}
        message={confirmDialog?.message ?? ''}
        icon={confirmDialog?.icon}
        tone={confirmDialog?.tone}
        confirmLabel={confirmDialog?.confirmLabel}
        cancelLabel={confirmDialog?.cancelLabel}
        onCancel={dismissConfirmDialog}
        onConfirm={() => confirmDialog?.onConfirm()}
      />
      <QuickControlsModal visible={quickEditorOpen} onClose={() => setQuickEditorOpen(false)} />
      <HeroPhotosModal visible={heroPhotosOpen} onClose={() => setHeroPhotosOpen(false)} />
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <CampinkProvider>
        <DashboardScreen />
      </CampinkProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  unfoldedOuter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: Platform.OS === 'web' ? 6 : 10,
  },
  leftPaneScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingBottom: Platform.OS === 'web' ? 12 : 16,
  },
  leftPaneScrollContentCompact: {
    paddingBottom: 8,
  },
  leftPaneScrollContentDense: {
    paddingBottom: 0,
  },
  leftControlGroup: {
    width: '100%',
  },
  paneScrollContent: {
    paddingBottom: 24,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: Platform.OS === 'web' ? 16 : 20,
  },
  scrollContentFoldedHome: {
    alignItems: 'center',
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  scrollContentFoldedDetail: {
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: Platform.OS === 'web' ? 4 : 8,
  },
  canvas: {
    width: '100%',
  },
  canvasHomeGrow: {
    flexGrow: 1,
  },
  canvasUnfolded: {
    maxWidth: 1060,
    flex: 1,
  },
  canvasFolded: {
    maxWidth: 420,
  },
  foldedPreviewFrame: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    paddingBottom: SPACING.xl,
  },
  twoColRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.lg,
  },
  leftCol: {
    flex: 0.95,
    minWidth: 0,
  },
  colDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: COLORS.divider,
  },
  rightCol: {
    flex: 1.05,
    minWidth: 0,
  },
  singleCol: {
    gap: SPACING.sm,
  },
  homeColumn: {
    flex: 1,
    justifyContent: 'flex-start',
    gap: SPACING.xs,
  },
  homeLowerPadded: {
    paddingHorizontal: SPACING.lg,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingVertical: 4,
    marginBottom: SPACING.xs,
  },
  backIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.7,
  },
  toastWrap: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  toastPill: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  toastText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
});
