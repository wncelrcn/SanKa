# Improved Language Detection Flow

## Overview

The voice chat agent now uses a **2-step process** for better language detection, especially for Filipino dialects:

1. **Whisper API** → Transcribes audio to text
2. **GPT-4o-mini LLM** → Analyzes text to detect precise language

This approach provides much better accuracy for similar dialects like Tagalog, Cebuano, Ilocano, etc.

---

## Complete Flow

### Step 1: User Speaks

```
User speaks in any supported language
↓
Audio recorded (m4a format)
```

### Step 2: Audio → Text (Whisper)

**File**: `lib/multilingualVoiceHandler.ts` → `detectLanguageFromVoice()`

```typescript
// Whisper transcribes audio to text (no language detection yet)
formData.append("model", "whisper-1");
formData.append("response_format", "text"); // Just get text
```

**Output**: Transcribed text (e.g., "Gusto ko pumunta sa Tagaytay")

### Step 3: Text → Language Detection (LLM)

**File**: `lib/multilingualVoiceHandler.ts` → `detectLanguageWithLLM()`

```typescript
// LLM analyzes text for precise language detection
model: "gpt-4o-mini";
```

**LLM Prompt** includes dialect-specific markers:

- **Tagalog**: "ako", "gusto ko", "sa", "ng", "mga", "po"
- **Cebuano**: "nako", "nimo", "og", "ug", "man", "pod", "gud"
- **Ilocano**: "daytoy", "dagiti", "iti", "ken", "nga"
- **Hiligaynon**: "gid", "sang", "mga", "sa amon"
- **Waray**: "waray", "hain", "diri"
- **Kapampangan**: "ku", "mu", "kang", "kaniti"
- **Pangasinan**: "say", "ed", "to"
- **Bikol**: "an", "sa", "nin"

**LLM Response** (JSON):

```json
{
  "languageCode": "tl",
  "languageName": "Tagalog",
  "confidence": "high",
  "reasoning": "Text contains 'gusto ko' and 'sa' which are Tagalog markers"
}
```

### Step 4: App Language Switch

**File**: `lib/multilingualVoiceHandler.ts` → `processMultilingualVoice()`

```typescript
// Automatically switch app language
await setCurrentLanguage(detectionResult.languageCode);
```

**Result**: Entire app UI switches to detected language

### Step 5: AI Response Generation

**File**: `lib/aiResponseHandler.ts` → `generateContextAwareResponse()`

```typescript
// AI generates response in the detected language
const response = await generateResponse(userText, detectedLanguageCode);
```

### Step 6: Text-to-Speech

**File**: `lib/multilingualTTS.ts` → `generateMultilingualSpeech()`

```typescript
// TTS uses detected language code
const audioUri = await generateMultilingualSpeech(response, languageCode);
```

**Voice Settings**:

- Voice: "nova" (cute and friendly for all languages)
- Speed: 1.15 (15% faster for higher pitch = cuter sound)
- Model: tts-1 (faster, lower latency)

---

## Supported Languages

### Filipino Dialects (Now Accurately Detected!)

- ✅ **Tagalog** (tl)
- ✅ **Cebuano** (ceb)
- ✅ **Ilocano** (ilo)
- ✅ **Hiligaynon** (hil)
- ✅ **Waray** (war)
- ✅ **Kapampangan** (pam)
- ✅ **Pangasinan** (pag)
- ✅ **Bikol** (bcl)

### Asian Languages

- Japanese (ja)
- Korean (ko)
- Chinese Simplified (zh)
- Chinese Traditional (zh-TW)
- Vietnamese (vi)
- Thai (th)
- Indonesian (id)
- Malay (ms)
- Hindi (hi)

### European & Others

- English (en, en-PH)
- Spanish (es)
- French (fr)
- German (de)
- Italian (it)
- Portuguese (pt)
- Russian (ru)
- Arabic (ar)

---

## Key Improvements

### Before (Whisper Only)

❌ Whisper couldn't distinguish Filipino dialects well
❌ Often detected all Filipino languages as just "Tagalog"
❌ Pattern matching was unreliable

### After (Whisper + LLM)

✅ **Step 1**: Whisper transcribes audio to text (what it's best at)
✅ **Step 2**: LLM analyzes text for precise dialect detection
✅ **Result**: Accurate detection of Cebuano, Ilocano, Hiligaynon, etc.

---

## Example Flow

### Scenario: User speaks in Cebuano

```
1. User: "Gusto nako moadto sa Tagaytay" (Cebuano)

2. Whisper API:
   Input: audio file
   Output: "Gusto nako moadto sa Tagaytay"

3. LLM Detection:
   Analyzes: "Gusto nako moadto sa Tagaytay"
   Detects: "nako" (Cebuano marker) vs "ko" (Tagalog)
   Result: {
     "languageCode": "ceb",
     "languageName": "Cebuano",
     "confidence": "high",
     "reasoning": "Text contains 'nako' and 'moadto' which are Cebuano markers"
   }

4. App switches to Cebuano

5. AI responds in Cebuano:
   "Maayo! Gusto ka ba motan-aw sa matahom nga talan-awon sa Tagaytay?"

6. TTS speaks response in Cebuano with cute voice
```

---

## Benefits

1. **Better Dialect Detection**: Can now accurately tell apart Tagalog, Cebuano, Ilocano, etc.
2. **LLM Reasoning**: Gets explanation for why a language was detected
3. **Confidence Scoring**: Know how certain the detection is
4. **Consistent Experience**: Same voice (Nova) across all languages
5. **Duolingo-like UX**: Speak any language, app adapts automatically

---

## Files Modified

1. **`lib/multilingualVoiceHandler.ts`**

   - Changed `detectLanguageFromVoice()` to use 2-step process
   - Added `detectLanguageWithLLM()` for LLM-based detection
   - Updated `detectLanguageFromText()` to use same LLM approach
   - Removed old pattern-matching helper functions

2. **`lib/multilingualTTS.ts`**

   - Already supports all language codes (no changes needed)
   - Uses "nova" voice for all languages
   - Speed 1.15 for cute/higher pitch

3. **`lib/aiResponseHandler.ts`**
   - Already uses detected language code (no changes needed)

---

## Testing Recommendations

Test with these dialect-specific phrases:

### Tagalog

"Gusto ko pumunta sa Tagaytay ngayong araw"

### Cebuano

"Gusto nako moadto sa Tagaytay karon"

### Ilocano

"Kayatko a mapan idiay Tagaytay ita nga aldaw"

### Hiligaynon

"Gusto ko gid magkadto sa Tagaytay subong"

### Waray

"Gusto ko makadto ha Tagaytay yana nga adlaw"

The LLM should now correctly identify each dialect!
