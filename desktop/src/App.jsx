import {useState} from 'react';
import AccountBar from './components/AccountBar.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import SessionDetails from './components/SessionDetails.jsx';
import SessionPreview from './components/SessionPreview.jsx';
import WindowHeader from './components/WindowHeader.jsx';
import {useAuth} from './hooks/useAuth.js';
import {useDesktopWindow} from './hooks/useDesktopWindow.js';
import {usePostureSession} from './hooks/usePostureSession.js';
import './mascot.css';
import './posture.css';

export default function App() {
  const auth = useAuth();
  if (auth.status === 'loading') return <div className="shell compact" aria-busy="true"/>;
  if (auth.status !== 'signed-in') {
    return <LoginScreen auth={auth} onClose={() => window.desktop?.close()}/>;
  }
  return <PostureApp auth={auth}/>;
}

function PostureApp({auth}) {
  const desktopWindow = useDesktopWindow();
  const session = usePostureSession(desktopWindow.visibleRef);
  const [showCamera, setShowCamera] = useState(true);
  const {expanded, windowVisible, toggleExpanded, close} = desktopWindow;

  return (
    <div
      className={`shell ${expanded ? 'expanded' : 'compact'}`}
      data-observed-at={session.lastObservation.current}
    >
      <WindowHeader
        expanded={expanded}
        running={session.running}
        selected={session.selected}
        onToggleExpanded={toggleExpanded}
        onOpenWeb={window.desktop?.openWeb && auth.user ? () => window.desktop.openWeb() : undefined}
        onClose={close}
      />
      <SessionPreview
        session={session}
        expanded={expanded}
        showCamera={showCamera}
        windowVisible={windowVisible}
      />
      {expanded && (
        <AccountBar
          user={auth.user}
          offline={auth.offline}
          onLogout={auth.logout}
          running={session.running}
          synced={session.sync.sync.pending === 0}
        />
      )}
      {expanded && (
        <SessionDetails
          session={session}
          showCamera={showCamera}
          onShowCameraChange={setShowCamera}
        />
      )}
      {!expanded && session.message && (
        <p className="compact-message" role="status">{session.message}</p>
      )}
    </div>
  );
}
