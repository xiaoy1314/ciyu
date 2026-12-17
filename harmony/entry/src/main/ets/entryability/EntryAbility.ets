import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';

export default class EntryAbility extends UIAbility {
  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(0x0000, 'Ciyu', 'Failed to load content: %{public}s', JSON.stringify(err));
        return;
      }
      windowStage.getMainWindow((werr, win) => {
        if (werr || !win) return;
        win.setWindowSystemBarProperties({
          statusBarColor: '#EAF0FF',
          statusBarContentColor: '#1E2440',
          navigationBarColor: '#EAF0FF',
          navigationBarContentColor: '#1E2440'
        }).catch(() => {});
      });
    });
  }
}
