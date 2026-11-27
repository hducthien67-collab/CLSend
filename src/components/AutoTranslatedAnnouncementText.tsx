import React, { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { LanguageCode, normalizeLanguageCode, pickLang } from '../context/LanguageContext';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  getCachedAnnouncementTranslation,
  requestSingleAnnouncementTranslation,
  saveCachedAnnouncementTranslation,
} from '../utils/announcements';
import { unwrapSecureBase64Message } from '../utils/base64Security';
import { renderClickableText } from '../utils/textFormat';

interface AutoTranslatedAnnouncementTextProps {
  messageId?: string;
  roomId: string;
  rawText: string;
  sourceLang?: string;
  translations?: Record<string, string>;
  currentLang: LanguageCode;
  isMe?: boolean;
  compact?: boolean;
}

export const AutoTranslatedAnnouncementText: React.FC<AutoTranslatedAnnouncementTextProps> = ({
  messageId,
  roomId,
  rawText,
  sourceLang,
  translations,
  currentLang,
  isMe = false,
  compact = false,
}) => {
  const normalizedLang = normalizeLanguageCode(currentLang);
  const originalText = unwrapSecureBase64Message(rawText || '').trim();

  const directFirestoreTranslation = translations?.[normalizedLang];
  const cachedTranslation = !directFirestoreTranslation
    ? getCachedAnnouncementTranslation(originalText, normalizedLang)
    : null;

  const [fetchedTranslation, setFetchedTranslation] = useState<string | null>(
    directFirestoreTranslation || cachedTranslation || null
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  // Sync if Firestore snapshot delivers precomputed translations
  useEffect(() => {
    if (directFirestoreTranslation) {
      saveCachedAnnouncementTranslation(originalText, normalizedLang, directFirestoreTranslation);
      setFetchedTranslation(directFirestoreTranslation);
      setIsTranslating(false);
    } else {
      const cached = getCachedAnnouncementTranslation(originalText, normalizedLang);
      setFetchedTranslation(cached);
    }
  }, [directFirestoreTranslation, originalText, normalizedLang]);

  // Reset original toggle when switching languages
  useEffect(() => {
    setShowOriginal(false);
  }, [normalizedLang]);

  // Automatically fetch translation for ANY of the 33 languages with zero commands
  useEffect(() => {
    if (!originalText) return;
    if (directFirestoreTranslation) return;
    if (sourceLang && normalizeLanguageCode(sourceLang) === normalizedLang) {
      setFetchedTranslation(originalText);
      return;
    }

    const cached = getCachedAnnouncementTranslation(originalText, normalizedLang);
    if (cached) {
      setFetchedTranslation(cached);
      return;
    }

    let cancelled = false;
    setIsTranslating(true);
    requestSingleAnnouncementTranslation(originalText, normalizedLang)
      .then((translated) => {
        if (cancelled) return;
        setIsTranslating(false);
        if (translated) {
          setFetchedTranslation(translated);
          // Persist back to Firestore so subsequent viewers get instant 0ms load
          if (
            messageId &&
            roomId === PUBLIC_ANNOUNCEMENT_ROOM_ID &&
            !messageId.startsWith('temp-')
          ) {
            updateDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
              [`translations.${normalizedLang}`]: translated,
            }).catch(() => {});
          }
        }
      })
      .catch(() => {
        if (!cancelled) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [originalText, normalizedLang, directFirestoreTranslation, sourceLang, messageId, roomId]);

  const activeTranslated = directFirestoreTranslation || fetchedTranslation;
  const hasDistinctTranslation = Boolean(
    activeTranslated &&
      originalText &&
      activeTranslated.trim() !== originalText.trim()
  );

  const displayedText = showOriginal
    ? originalText
    : activeTranslated || originalText;

  return (
    <div className="space-y-1.5">
      <div
        className={`${
          compact ? 'text-xs' : 'text-xs sm:text-[13px]'
        } leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full chat-message-text select-text cursor-text [user-select:text] selection:bg-emerald-500 selection:text-slate-950`}
        data-chat-message="true"
      >
        {renderClickableText(displayedText, isMe)}
      </div>

      {hasDistinctTranslation && !isTranslating && (
        <div className="flex items-center justify-end pt-0.5 text-[10px] text-slate-400/90 select-none">
          <button
            type="button"
            onClick={() => setShowOriginal((prev) => !prev)}
            className="text-emerald-300/90 hover:text-emerald-200 underline underline-offset-2 cursor-pointer"
          >
            {showOriginal
              ? pickLang(currentLang, 'Xem bản dịch', 'Show translation', '查看译文')
              : pickLang(currentLang, 'Xem bản gốc', 'View original', '查看原文')}
          </button>
        </div>
      )}
    </div>
  );
};
