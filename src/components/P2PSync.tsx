import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  Check,
  Copy,
  Download,
  Laptop,
  Link2,
  RefreshCw,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  createBackupPayload,
  getAllDailyActivity,
  getAllGameScores,
  getAllProgress,
  mergeSyncData,
  parseAndImportBackup,
} from '../db';
import type { DailyActivity, GameBestScore, MergeSummary, UserProgress } from '../types';

interface P2PSyncProps {
  onProgressSynced: () => Promise<void>;
}

type SyncMode = 'host' | 'client';

interface SyncPacket {
  type: 'toeic-sync-v1' | 'toeic-sync-v2';
  userProgress: UserProgress[];
  dailyActivity?: DailyActivity[];
  gameScores?: GameBestScore[];
}

const PEER_PREFIX = 'toeic400sprint-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .replace(/^toeic400sprint-/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
}

export function P2PSync({ onProgressSynced }: P2PSyncProps) {
  const [mode, setMode] = useState<SyncMode>('host');
  const [roomCode, setRoomCode] = useState<string>('');
  const [inputCode, setInputCode] = useState<string>('');
  const [status, setStatus] = useState<string>('準備建立主機連線...');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [mergeSummary, setMergeSummary] = useState<MergeSummary | null>(null);

  const peerRef = useRef<Peer | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputId = useId();
  const scannerElementId = 'toeic-qr-reader';

  const destroyPeer = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.destroy();
      peerRef.current = null;
    }
  }, []);

  const stopScanner = useCallback(async () => {
    const activeScanner = scannerRef.current;
    scannerRef.current = null;
    if (activeScanner) {
      try {
        if (activeScanner.isScanning) {
          await activeScanner.stop();
        }
        activeScanner.clear();
      } catch {
        // 忽略相機已停止時的重複清理錯誤
      }
    }
    setScanning(false);
  }, []);

  const handleIncomingSyncData = useCallback(
    async (packet: unknown, conn: DataConnection, sendReply: boolean) => {
      if (
        !packet ||
        typeof packet !== 'object' ||
        ((packet as SyncPacket).type !== 'toeic-sync-v1' && (packet as SyncPacket).type !== 'toeic-sync-v2') ||
        !Array.isArray((packet as SyncPacket).userProgress)
      ) {
        return;
      }

      const syncPkg = packet as SyncPacket;
      const summary = await mergeSyncData(
        syncPkg.userProgress,
        Array.isArray(syncPkg.dailyActivity) ? syncPkg.dailyActivity : [],
        Array.isArray(syncPkg.gameScores) ? syncPkg.gameScores : [],
      );
      await onProgressSynced();

      if (sendReply) {
        const [latestLocal, latestActivity, latestScores] = await Promise.all([
          getAllProgress(),
          getAllDailyActivity(),
          getAllGameScores(),
        ]);
        const reply: SyncPacket = {
          type: 'toeic-sync-v2',
          userProgress: latestLocal,
          dailyActivity: latestActivity,
          gameScores: latestScores,
        };
        conn.send(reply);
      }

      setMergeSummary(summary);
      setStatus('雙向同步完成！已保留兩端最新學習紀錄與活躍熱力圖。');
      setConnecting(false);
    },
    [onProgressSynced],
  );

  const startHostSession = useCallback(() => {
    destroyPeer();
    setErrorMsg('');
    setMergeSummary(null);

    const newCode = generateRoomCode();
    const peerId = `${PEER_PREFIX}${newCode.toLowerCase()}`;
    setRoomCode(newCode);
    setStatus('正在連線至 PeerJS 信令伺服器...');

    const peer = new Peer(peerId, { debug: 0 });
    peerRef.current = peer;

    peer.on('open', () => {
      setStatus('主機就緒！請用手機掃描 QR Code 或輸入連接碼。');
    });

    peer.on('connection', (conn) => {
      setStatus('已收到手機連線，正在交換進度資料...');
      conn.on('data', (data) => {
        void handleIncomingSyncData(data, conn, true);
      });
      conn.on('error', (err) => {
        setErrorMsg(`資料通道錯誤：${err.message}`);
      });
    });

    peer.on('error', (err) => {
      setErrorMsg(`主機連線異常（${err.type}）：請稍後點「重新產生」重試。`);
      setStatus('主機尚未連線');
    });
  }, [destroyPeer, handleIncomingSyncData]);

  useEffect(() => {
    if (mode === 'host') {
      void stopScanner();
      startHostSession();
    } else {
      destroyPeer();
      setErrorMsg('');
      setStatus('請掃描電腦上的 QR Code，或手動輸入 6 碼連接碼。');
    }

    return () => {
      destroyPeer();
      void stopScanner();
    };
  }, [mode, startHostSession, destroyPeer, stopScanner]);

  const connectToHost = useCallback(
    async (rawTargetCode: string) => {
      const normalized = normalizeRoomCode(rawTargetCode);
      if (normalized.length < 4) {
        setErrorMsg('請輸入有效的連接碼（6 碼英數字）。');
        return;
      }

      await stopScanner();
      destroyPeer();
      setErrorMsg('');
      setMergeSummary(null);
      setConnecting(true);
      setStatus(`正在連線至主機 ${normalized}...`);

      const peer = new Peer({ debug: 0 });
      peerRef.current = peer;

      peer.on('open', () => {
        const targetId = `${PEER_PREFIX}${normalized.toLowerCase()}`;
        const conn = peer.connect(targetId, { reliable: true });

        const timeoutId = window.setTimeout(() => {
          setConnecting((stillConnecting) => {
            if (stillConnecting) {
              setErrorMsg('連線逾時，請確認電腦端仍停留在「主機模式」且連接碼無誤。');
              setStatus('連線逾時');
            }
            return false;
          });
        }, 12000);

        conn.on('open', async () => {
          window.clearTimeout(timeoutId);
          setStatus('已連上主機，正在傳送本機進度...');
          const [localRecords, localActivity, localScores] = await Promise.all([
            getAllProgress(),
            getAllDailyActivity(),
            getAllGameScores(),
          ]);
          const packet: SyncPacket = {
            type: 'toeic-sync-v2',
            userProgress: localRecords,
            dailyActivity: localActivity,
            gameScores: localScores,
          };
          conn.send(packet);
        });

        conn.on('data', (data) => {
          window.clearTimeout(timeoutId);
          void handleIncomingSyncData(data, conn, false);
        });

        conn.on('error', (err) => {
          window.clearTimeout(timeoutId);
          setErrorMsg(`連線失敗：${err.message}`);
          setConnecting(false);
        });
      });

      peer.on('error', (err) => {
        setErrorMsg(`找不到主機或網路受限（${err.type}），請確認連接碼或改用 JSON 備份。`);
        setConnecting(false);
        setStatus('連線失敗');
      });
    },
    [destroyPeer, handleIncomingSyncData, stopScanner],
  );

  const startScanner = async () => {
    setErrorMsg('');
    setScanning(true);

    window.setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode(scannerElementId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            const code = normalizeRoomCode(decodedText);
            if (code) {
              setInputCode(code);
              void connectToHost(code);
            }
          },
          () => {},
        );
      } catch {
        setErrorMsg('無法開啟相機（請確認瀏覽器已允許相機權限，或直接手動輸入連接碼）。');
        setScanning(false);
      }
    }, 60);
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('無法自動複製，請手動抄寫畫面上方的 6 碼連接碼。');
    }
  };

  const handleExportJson = async () => {
    setErrorMsg('');
    const payload = await createBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `toeic-sprint-backup-${today}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus(`已匯出 JSON 備份檔（共 ${payload.userProgress.length} 筆紀錄）。`);
  };

  const handleImportJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg('');
    try {
      const text = await file.text();
      const summary = await parseAndImportBackup(text);
      await onProgressSynced();
      setMergeSummary(summary);
      setStatus('JSON 備份檔匯入並合併完成！');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '匯入失敗，請檢查檔案內容。');
    }
  };

  return (
    <div className="space-y-4 animate-pop-in">
      <div>
        <h1 className="text-xl font-black">P2P 進度同步中心</h1>
        <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
          點對點直連同步（Last-Write-Wins），連同熱力圖與遊戲紀錄一起合併。
        </p>
      </div>

      {/* 模式切換 */}
      <div className="neo-card grid grid-cols-2 gap-2 p-1.5">
        <button
          type="button"
          aria-pressed={mode === 'host'}
          onClick={() => setMode('host')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-black transition ${
            mode === 'host' ? 'neo-btn neo-btn-grad' : ''
          }`}
          style={mode === 'host' ? undefined : { color: 'var(--ink-muted)' }}
        >
          <Laptop className="h-4 w-4" aria-hidden="true" />
          主機模式（電腦）
        </button>

        <button
          type="button"
          aria-pressed={mode === 'client'}
          onClick={() => setMode('client')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-black transition ${
            mode === 'client' ? 'neo-btn neo-btn-mint' : ''
          }`}
          style={mode === 'client' ? undefined : { color: 'var(--ink-muted)' }}
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          客戶端模式（手機）
        </button>
      </div>

      {mode === 'host' ? (
        <section className="neo-card p-5 text-center">
          <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            手機開啟本網站 → 客戶端模式 → 掃描下方 QR Code
          </p>

          <div
            className="mx-auto mt-4 inline-flex rounded-2xl bg-white p-4"
            style={{ border: '2.5px solid var(--border-color)', boxShadow: 'var(--shadow-neo-sm)' }}
          >
            {roomCode ? (
              <QRCodeSVG value={roomCode} size={188} level="M" />
            ) : (
              <div className="h-[188px] w-[188px] animate-pulse rounded bg-slate-200" />
            )}
          </div>

          <div className="mt-4">
            <p className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>簡易連接碼</p>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <span
                className="rounded-xl px-4 py-2 font-mono text-2xl font-black tracking-[0.2em]"
                style={{
                  background: 'var(--bg-card-soft)',
                  border: '2px solid var(--border-color)',
                  boxShadow: 'var(--shadow-neo-xs)',
                }}
              >
                {roomCode || '------'}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                aria-label="複製連接碼"
                className="neo-btn flex h-12 w-12 items-center justify-center p-0"
              >
                {copied ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startHostSession}
            className="neo-btn mt-4 inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            重新產生連接碼
          </button>
        </section>
      ) : (
        <section className="neo-card space-y-4 p-5">
          {!scanning ? (
            <button
              type="button"
              onClick={() => void startScanner()}
              className="neo-btn neo-btn-mint flex min-h-[50px] w-full items-center justify-center gap-2 px-4 py-3 text-sm"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
              開啟相機掃描電腦 QR Code
            </button>
          ) : (
            <div className="space-y-2">
              <div
                id={scannerElementId}
                className="overflow-hidden rounded-xl bg-black"
                style={{ border: '2px solid var(--border-color)' }}
              />
              <button
                type="button"
                onClick={() => void stopScanner()}
                className="neo-btn w-full py-2.5 text-xs"
              >
                關閉相機
              </button>
            </div>
          )}

          <div className="neo-divider pt-3 text-center text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            或手動輸入 6 碼連接碼
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void connectToHost(inputCode);
            }}
            className="space-y-2.5"
          >
            <label htmlFor={codeInputId} className="block text-xs font-black">
              電腦端連接碼
            </label>
            <div className="flex gap-2">
              <input
                id={codeInputId}
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                placeholder="例如 A7K9P2"
                maxLength={24}
                autoCapitalize="characters"
                className="neo-input min-h-[46px] flex-1 px-3.5 font-mono text-lg tracking-widest uppercase"
              />
              <button
                type="submit"
                disabled={connecting}
                className="neo-btn neo-btn-grad inline-flex min-h-[46px] items-center gap-1.5 px-4 text-sm"
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                {connecting ? '連線中' : '同步'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 狀態與合併報告 */}
      <div aria-live="polite" className="space-y-2">
        <div className="neo-card-soft px-4 py-3 text-xs font-bold">
          狀態：{status}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="neo-card-soft px-4 py-3 text-xs font-black"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger-ink)' }}
          >
            {errorMsg}
          </div>
        )}

        {mergeSummary && (
          <div className="neo-card p-4 text-xs" style={{ background: 'var(--ok-soft)' }}>
            <p className="font-black">✦ 同步合併報告</p>
            <ul className="mt-2 grid grid-cols-2 gap-1.5 font-bold">
              <li>收到遠端紀錄：{mergeSummary.totalReceived} 筆</li>
              <li>新增進度：{mergeSummary.addedFromRemote} 筆</li>
              <li>覆寫為較新：{mergeSummary.updatedFromRemote} 筆</li>
              <li>本機現有總數：{mergeSummary.totalAfterMerge} 筆</li>
            </ul>
          </div>
        )}
      </div>

      {/* 手動備份方案 */}
      <section className="neo-card p-4">
        <h2 className="text-sm font-black">手動備份方案（JSON 檔案）</h2>
        <p className="mt-1 text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
          若網路限制 WebRTC，可直接匯出進度檔傳到另一台裝置匯入合併。
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="neo-btn flex min-h-[44px] items-center justify-center gap-2 px-3 py-2 text-xs"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            匯出 JSON 備份
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="neo-btn neo-btn-mint flex min-h-[44px] items-center justify-center gap-2 px-3 py-2 text-xs"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            匯入 JSON 合併
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
            aria-label="選擇 JSON 備份檔"
          />
        </div>
      </section>
    </div>
  );
}
