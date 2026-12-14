import { useState } from 'react'
import { RefreshCw, Trash2, Volume2 } from 'lucide-react'
import { useRobot } from '../context/RobotContext'
import { useNexusPet } from '../nexus/pet/NexusPetContext'
import { playPetSound, unlockPetAudio } from '../nexus/pet/NexusAudioController'
import type { AttentionIntensity, MovementArea, PetSize } from '../nexus/pet/types'

export default function NexusPetSettings() {
  const {
    settings,
    updateSettings,
    serverStatus,
    aiMode,
    refreshStatus,
    clearChat,
    resetMemory,
    sendMessage,
  } = useRobot()
  const { petSettings, updatePetSettings, resetAllPetSettings, triggerPetAction } = useNexusPet()
  const [aiTestMsg, setAiTestMsg] = useState<string | null>(null)

  const testAI = async () => {
    setAiTestMsg('Testing server AI...')
    await refreshStatus()
    if (!serverStatus.configured) {
      setAiTestMsg('Server LLM is not configured. Using Local Assistant fallback.')
      return
    }
    if (!settings.aiEnabled) {
      setAiTestMsg('Gemini is configured on server! Enable "Real AI Mode" above to test live inference.')
      return
    }
    await sendMessage('Say hello as NEXUS-7 in one short sentence.')
    setAiTestMsg('Live Gemini test message sent to chat!')
  }

  const testSound = () => {
    unlockPetAudio()
    playPetSound('dance', {
      masterMute: petSettings.masterMute,
      soundEnabled: settings.soundEnabled,
      attentionSoundEnabled: petSettings.attentionSoundEnabled,
      volume: settings.volume,
    })
  }

  return (
    <div className="nexus-panel-body nexus-settings-scroll">
      <div className="nexus-status-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="muted small">AI Mode</span>
          <strong className="small">
            {aiMode === 'real' ? 'Real AI (Gemini)' : aiMode === 'local' ? 'Local Assistant (Non-LLM)' : 'AI Unavailable'}
          </strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <span className="muted small">
            Provider: <strong>{serverStatus.configured ? `${serverStatus.provider} · ${serverStatus.model}` : 'Not configured'}</strong>
          </span>
          <button type="button" className="btn sm" onClick={() => void testAI()}>
            <RefreshCw size={12} /> Test AI
          </button>
        </div>
        {aiTestMsg && <div className="muted small" style={{ marginTop: 6 }}>{aiTestMsg}</div>}
      </div>

      <div className="pet-quick-actions">
        <span className="muted small" style={{ width: '100%', fontWeight: 600 }}>Quick Gesture Triggers</span>
        {(['walk', 'run', 'jump', 'dance', 'breakdance', 'spin', 'peekaboo', 'celebrate'] as const).map((g) => (
          <button
            key={g}
            type="button"
            className="nexus-chip"
            onClick={() => triggerPetAction(g, g === 'peekaboo' ? 'edge_peek' : g === 'celebrate' ? 'stay' : 'roam', 'playful')}
          >
            {g}
          </button>
        ))}
      </div>

      <div className="pet-settings-group">Movement</div>
      <label className="nexus-setting">
        <span>Autonomous Movement</span>
        <input type="checkbox" checked={petSettings.autonomousMovement} onChange={(e) => updatePetSettings({ autonomousMovement: e.target.checked })} />
      </label>
      <div className="nexus-setting-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
          <span>Movement Speed</span><strong className="mono">{petSettings.movementSpeed.toFixed(1)}x</strong>
        </div>
        <input type="range" min={0.5} max={1.8} step={0.1} value={petSettings.movementSpeed} onChange={(e) => updatePetSettings({ movementSpeed: Number(e.target.value) })} />
      </div>
      <div className="nexus-setting-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
          <span>Animation Intensity</span><strong className="mono">{Math.round(petSettings.animationIntensity * 100)}%</strong>
        </div>
        <input type="range" min={0.5} max={1.5} step={0.1} value={petSettings.animationIntensity} onChange={(e) => updatePetSettings({ animationIntensity: Number(e.target.value) })} />
      </div>
      <div className="nexus-setting-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
          <span>Roam Frequency</span><strong className="mono">{petSettings.roamFrequencySec}s</strong>
        </div>
        <input type="range" min={6} max={30} step={1} value={petSettings.roamFrequencySec} onChange={(e) => updatePetSettings({ roamFrequencySec: Number(e.target.value) })} />
      </div>
      <label className="nexus-setting">
        <span>Enable Dancing</span>
        <input type="checkbox" checked={petSettings.enableDancing} onChange={(e) => updatePetSettings({ enableDancing: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Enable Playful Gestures</span>
        <input type="checkbox" checked={petSettings.enablePlayfulGestures} onChange={(e) => updatePetSettings({ enablePlayfulGestures: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Cursor Interaction (Dodge/React)</span>
        <input type="checkbox" checked={petSettings.enableCursorInteraction} onChange={(e) => updatePetSettings({ enableCursorInteraction: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Drag &amp; Drop Robot</span>
        <input type="checkbox" checked={petSettings.enableDragDrop} onChange={(e) => updatePetSettings({ enableDragDrop: e.target.checked })} />
      </label>

      <div className="pet-settings-group">Attention &amp; Focus</div>
      <label className="nexus-setting">
        <span>Proactive Behavior</span>
        <input type="checkbox" checked={settings.proactiveEnabled} onChange={(e) => updateSettings({ proactiveEnabled: e.target.checked })} />
      </label>
      <div className="nexus-setting-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
          <span>Inactivity Threshold</span><strong className="mono">{petSettings.inactivityThresholdSec}s</strong>
        </div>
        <input type="range" min={3} max={20} step={1} value={petSettings.inactivityThresholdSec} onChange={(e) => updatePetSettings({ inactivityThresholdSec: Number(e.target.value) })} />
      </div>
      <div className="nexus-setting-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
          <span>Attention Cooldown</span><strong className="mono">{petSettings.cooldownSec}s</strong>
        </div>
        <input type="range" min={15} max={180} step={5} value={petSettings.cooldownSec} onChange={(e) => updatePetSettings({ cooldownSec: Number(e.target.value) })} />
      </div>
      <div className="nexus-setting">
        <span>Attention Intensity</span>
        <select value={petSettings.attentionIntensity} onChange={(e) => updatePetSettings({ attentionIntensity: e.target.value as AttentionIntensity })}>
          <option value="gentle">Gentle</option>
          <option value="balanced">Balanced</option>
          <option value="playful">Playful</option>
        </select>
      </div>
      <label className="nexus-setting">
        <span>Focus Companion Mode</span>
        <input type="checkbox" checked={petSettings.focusCompanionMode} onChange={(e) => updatePetSettings({ focusCompanionMode: e.target.checked })} />
      </label>

      <div className="pet-settings-group">AI &amp; Language</div>
      <label className="nexus-setting">
        <span>Real AI Mode (Gemini Opt-In)</span>
        <input type="checkbox" checked={settings.aiEnabled} onChange={(e) => updateSettings({ aiEnabled: e.target.checked })} />
      </label>
      <div className="nexus-setting">
        <span>Language</span>
        <select value={settings.language} onChange={(e) => updateSettings({ language: e.target.value as typeof settings.language })}>
          <option value="auto">Auto (Match User)</option>
          <option value="en">English</option>
          <option value="ar">Arabic (MSA)</option>
          <option value="ar-eg">Egyptian Arabic</option>
        </select>
      </div>
      <div className="nexus-setting">
        <span>Explanation Depth</span>
        <select value={settings.detail} onChange={(e) => updateSettings({ detail: e.target.value as typeof settings.detail })}>
          <option value="short">Concise</option>
          <option value="detailed">Detailed</option>
        </select>
      </div>

      <div className="pet-settings-group">Sound &amp; Speech</div>
      <label className="nexus-setting">
        <span>Master Mute</span>
        <input type="checkbox" checked={petSettings.masterMute} onChange={(e) => updatePetSettings({ masterMute: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Sound Effects</span>
        <input type="checkbox" checked={settings.soundEnabled} onChange={(e) => updateSettings({ soundEnabled: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Attention Sounds</span>
        <input type="checkbox" checked={petSettings.attentionSoundEnabled} onChange={(e) => updatePetSettings({ attentionSoundEnabled: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Spoken Voice (EN/AR)</span>
        <input type="checkbox" checked={settings.voiceEnabled} onChange={(e) => updateSettings({ voiceEnabled: e.target.checked })} />
      </label>
      <div className="nexus-setting-col">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
          <span>Volume</span><strong className="mono">{Math.round(settings.volume * 100)}%</strong>
        </div>
        <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => updateSettings({ volume: Number(e.target.value) })} />
      </div>

      <div className="pet-settings-group">Appearance &amp; Privacy</div>
      <div className="nexus-setting">
        <span>Robot Size</span>
        <select value={petSettings.petSize} onChange={(e) => updatePetSettings({ petSize: e.target.value as PetSize })}>
          <option value="sm">Small</option>
          <option value="md">Medium</option>
          <option value="lg">Large</option>
        </select>
      </div>
      <div className="nexus-setting">
        <span>Movement Area</span>
        <select value={petSettings.movementArea} onChange={(e) => updatePetSettings({ movementArea: e.target.value as MovementArea })}>
          <option value="full">Full Viewport</option>
          <option value="bottom">Bottom Floor</option>
          <option value="sides">Screen Sides</option>
        </select>
      </div>
      <label className="nexus-setting">
        <span>Always-Visible Robot</span>
        <input type="checkbox" checked={petSettings.alwaysVisible} onChange={(e) => updatePetSettings({ alwaysVisible: e.target.checked })} />
      </label>
      <label className="nexus-setting">
        <span>Remember Chat in Browser</span>
        <input type="checkbox" checked={settings.memoryEnabled} onChange={(e) => updateSettings({ memoryEnabled: e.target.checked })} />
      </label>

      <div className="nexus-setting-actions">
        <button type="button" className="btn sm" onClick={testSound}><Volume2 size={12} /> Test Sound</button>
        <button type="button" className="btn sm" onClick={() => updatePetSettings({ sleeping: !petSettings.sleeping })}>
          {petSettings.sleeping ? 'Wake Up' : 'Sleep'}
        </button>
        <button type="button" className="btn sm" onClick={clearChat}><Trash2 size={12} /> Clear Chat</button>
        <button type="button" className="btn sm" onClick={() => { resetMemory(); resetAllPetSettings() }}>Reset All</button>
      </div>
    </div>
  )
}
