export type SupportedLanguage = 'auto' | 'ur' | 'hi' | 'en' | 'ar';
export type ResolvedLanguage = 'ur' | 'hi' | 'en' | 'ar';
export type GenerationMode = 'gemini' | 'custom';
export type GeminiTtsModel = 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
export type GeminiVoiceName = 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';

export type SpeakingStyleId =
  | 'normal'
  | 'emotional'
  | 'serious'
  | 'dramatic'
  | 'inspirational'
  | 'storytelling'
  | 'documentary'
  | 'calm'
  | 'energetic'
  | 'news_presenter';

export type SpeakingPaceId = 'very_slow' | 'slow' | 'natural' | 'measured_fast' | 'energetic_fast';

export interface GeminiVoiceProfile {
  id: GeminiVoiceName;
  name: string;
  gender: 'male' | 'female';
  category: string;
  archetype: string;
  description: string;
  bestFor: string[];
  recommendedStyle: SpeakingStyleId;
  previewText: Record<ResolvedLanguage, string>;
}

export interface SpeakingStyleOption {
  id: SpeakingStyleId;
  label: string;
  description: string;
  promptDirective: string;
}

export interface SpeakingPaceOption {
  id: SpeakingPaceId;
  label: string;
  rateLabel: string;
  promptDirective: string;
}

export interface NarrationTemplate {
  id: string;
  title: string;
  category: string;
  language: ResolvedLanguage;
  voiceId: GeminiVoiceName;
  model: GeminiTtsModel;
  style: SpeakingStyleId;
  pace: SpeakingPaceId;
  customInstruction: string;
  sampleText: string;
}

export interface CustomClonedVoice {
  voiceId: string;
  name: string;
  description: string;
  previewUrl?: string;
  category?: string;
  isEditable?: boolean;
  createdAt?: string;
}

export interface CustomVoiceSettings {
  stability: number; // 0 to 1
  similarityBoost: number; // 0 to 1
  style: number; // 0 to 1
  speed: number; // 0.7 to 1.2
}

export const GEMINI_TTS_MODELS: {
  id: GeminiTtsModel;
  name: string;
  summary: string;
  recommendedFor: string;
}[] = [
  {
    id: 'gemini-3.8-flash-lite-tts',
    name: 'Gemini 3.8 Flash Lite TTS',
    summary: 'Fast, natural, high-efficiency speech synthesis for long scripts and everyday narration.',
    recommendedFor: 'Long-form Urdu/Hindi/English videos, daily reels, fast turnaround',
  },
  {
    id: 'gemini-3.8-flash-tts',
    name: 'Gemini 3.8 Flash TTS',
    summary: 'Flagship expressive speech model with enhanced adherence to detailed vocal style and persona direction.',
    recommendedFor: 'Islamic documentaries, dramatic storytelling, custom vocal direction',
  },
];

export const GEMINI_PREBUILT_VOICES: GeminiVoiceProfile[] = [
  {
    id: 'Charon',
    name: 'Charon',
    gender: 'male',
    category: 'Deep Male Narration',
    archetype: 'Mature · Resonant · Grounded',
    description: 'Rich, composed deep male baritone with dignified pacing and clear articulation.',
    bestFor: ['Islamic Educational Videos', 'Urdu Documentary', 'Serious Storytelling'],
    recommendedStyle: 'documentary',
    previewText: {
      ur: 'السلام علیکم۔ صبر اور شکر وہ دو ستون ہیں جو انسان کے دل کو حقیقی سکون عطا کرتے ہیں۔',
      hi: 'नमस्कार। धैर्य और सच्चाई जीवन की सबसे बड़ी शक्ति हैं, जो हर अंधेरे में राह दिखाती हैं।',
      en: 'Peace be upon you. History remembers not just the loud victories, but the quiet endurance of those who stood firm.',
      ar: 'السلام عليكم ورحمة الله وبركاته. إن الصبر والسكينة هما مفتاح الطمأنينة في قلب الإنسان.',
    },
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    gender: 'male',
    category: 'Professional Documentary',
    archetype: 'Bold · Authoritative · Commanding',
    description: 'Strong, weighty male narrator voice built for cinematic documentaries and impactful storytelling.',
    bestFor: ['Historical Narration', 'Dramatic Reels', 'Inspirational Speeches'],
    recommendedStyle: 'dramatic',
    previewText: {
      ur: 'تاریخ کے اوراق گواہ ہیں کہ عظیم تبدیلیاں ہمیشہ مضبوط ارادے اور سچے یقین سے جنم لیتی ہیں۔',
      hi: 'इतिहास गवाह है कि बड़े बदलाव हमेशा अटूट विश्वास और मजबूत इरादे से ही जन्म लेते हैं।',
      en: 'Across centuries of shifting empires, one enduring truth remained written in stone and memory.',
      ar: 'يشهد التاريخ أن أعظم التحولات تبدأ دائماً بإرادة صادقة ويقين راسخ لا يتزعزع.',
    },
  },
  {
    id: 'Puck',
    name: 'Puck',
    gender: 'male',
    category: 'Natural Conversational',
    archetype: 'Warm · Clear · Approachable',
    description: 'Natural, expressive male voice with lively rhythm for modern reels, explainers, and reflections.',
    bestFor: ['Instagram Reels', 'Conversational Explainers', 'Youth Education'],
    recommendedStyle: 'storytelling',
    previewText: {
      ur: 'کبھی آپ نے سوچا ہے کہ روزمرہ کی ایک چھوٹی سی نیکی کسی کی پوری زندگی بدل سکتی ہے؟',
      hi: 'क्या आपने कभी सोचा है कि एक छोटी सी अच्छी आदत हर दिन आपकी ज़िंदगी को कैसे बदल सकती है?',
      en: 'Have you ever noticed how a single quiet habit, practiced every morning, can reshape your entire year?',
      ar: 'هل فكرت يوماً كيف يمكن لعمل بسيط وصادق أن يغير يوم إنسان بالكامل؟',
    },
  },
  {
    id: 'Kore',
    name: 'Kore',
    gender: 'female',
    category: 'Professional Broadcast',
    archetype: 'Crisp · Articulate · Poised',
    description: 'Poised, clear female voice with balanced authority suited for news, documentaries, and education.',
    bestFor: ['Documentary Narration', 'News Presenter', 'Educational Explainers'],
    recommendedStyle: 'news_presenter',
    previewText: {
      ur: 'آج کے اس خصوصی پروگرام میں ہم علم، تہذیب اور انسانی تاریخ کے ایک اہم باب کا جائزہ لیں گے۔',
      hi: 'आज के इस विशेष सत्र में हम ज्ञान, संस्कृति और इतिहास के एक महत्वपूर्ण अध्याय को समझेंगे।',
      en: 'In this episode, we trace the manuscripts, scholars, and architectural wonders that shaped an era.',
      ar: 'في هذه الحلقة الخاصة، نستعرض معكم فصلاً مضيئاً من تاريخ العلم والمعرفة والحضارة.',
    },
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    gender: 'female',
    category: 'Soft & Gentle Narration',
    archetype: 'Soft · Gentle · Soothing',
    description: 'Warm, gentle female narration voice designed for calm reflections, poetry, and serene storytelling.',
    bestFor: ['Calm Reflections', 'Soft Storytelling', 'Bedtime & Mindful Narration'],
    recommendedStyle: 'calm',
    previewText: {
      ur: 'خاموشی کے ان لمحوں میں دل کو ٹھہراؤ ملتا ہے، اور ہر دعا ایک نئی امید بن کر ابھرتی ہے۔',
      hi: 'शांति के इन पलों में मन को सुकून मिलता है, और हर नई सुबह एक खूबसूरत उम्मीद लेकर आती है।',
      en: 'Take a slow breath and let the noise fade away; clarity arrives when the heart grows still.',
      ar: 'في لحظات الهدوء والسكينة، يجد القلب راحته وتشرق في النفس طمأنينة عميقة.',
    },
  },
];

export const SPEAKING_STYLES: SpeakingStyleOption[] = [
  {
    id: 'normal',
    label: 'Normal',
    description: 'Balanced, clean everyday speech',
    promptDirective: 'Natural, clear, well-balanced human delivery with authentic breathing and sentence flow',
  },
  {
    id: 'documentary',
    label: 'Documentary',
    description: 'Measured, authoritative broadcast narration',
    promptDirective: 'Professional documentary narrator tone, composed, dignified, measured cadence with deliberate pauses between thoughts',
  },
  {
    id: 'serious',
    label: 'Serious',
    description: 'Respectful, grounded, earnest tone',
    promptDirective: 'Serious, respectful, earnest and grounded delivery without theatrical exaggeration',
  },
  {
    id: 'emotional',
    label: 'Emotional',
    description: 'Heartfelt, tender, deeply moving',
    promptDirective: 'Deeply heartfelt, empathetic, and emotionally resonant vocal expression with gentle warmth and sincere pauses',
  },
  {
    id: 'storytelling',
    label: 'Storytelling',
    description: 'Engaging narrative arc and vivid cadence',
    promptDirective: 'Captivating master storyteller cadence with warm phrasing, natural suspense, and expressive rhythm',
  },
  {
    id: 'dramatic',
    label: 'Dramatic',
    description: 'Cinematic weight and compelling emphasis',
    promptDirective: 'Cinematic, dramatic narration with strong tonal gravity, poignant pauses, and commanding emphasis',
  },
  {
    id: 'inspirational',
    label: 'Inspirational',
    description: 'Uplifting, hopeful, encouraging presence',
    promptDirective: 'Warm, uplifting, inspirational delivery that motivates with sincerity, confidence, and clarity',
  },
  {
    id: 'calm',
    label: 'Calm',
    description: 'Peaceful, soft, unhurried serenity',
    promptDirective: 'Calm, tranquil, softly spoken narration with unhurried phrasing and soothing warmth',
  },
  {
    id: 'energetic',
    label: 'Energetic',
    description: 'Vibrant, crisp, engaging for Reels',
    promptDirective: 'Lively, engaging, crisp and energetic delivery tailored for short-form Reels and dynamic hooks',
  },
  {
    id: 'news_presenter',
    label: 'News Presenter',
    description: 'Crisp, objective broadcast anchor',
    promptDirective: 'Polished broadcast news anchor style with crisp diction, steady pacing, and formal clarity',
  },
];

export const SPEAKING_PACES: SpeakingPaceOption[] = [
  {
    id: 'very_slow',
    label: 'Reflective',
    rateLabel: '0.80×',
    promptDirective: 'Speak at a slow, unhurried, reflective pace with generous pauses between clauses and paragraphs.',
  },
  {
    id: 'slow',
    label: 'Measured',
    rateLabel: '0.90×',
    promptDirective: 'Speak at a slightly slower, deliberate documentary pace with clear pauses for comprehension.',
  },
  {
    id: 'natural',
    label: 'Natural',
    rateLabel: '1.00×',
    promptDirective: 'Speak at a natural, comfortable human conversational tempo.',
  },
  {
    id: 'measured_fast',
    label: 'Crisp',
    rateLabel: '1.12×',
    promptDirective: 'Speak at a crisp, slightly brisk pace suitable for engaging social media videos while staying articulate.',
  },
  {
    id: 'energetic_fast',
    label: 'Dynamic',
    rateLabel: '1.22×',
    promptDirective: 'Speak at an energetic, brisk, tight pace with minimal dead air while keeping every syllable clear.',
  },
];

export const LANGUAGE_OPTIONS: {
  id: SupportedLanguage;
  label: string;
  nativeLabel: string;
  rtl: boolean;
}[] = [
  { id: 'auto', label: 'Auto-Detect', nativeLabel: 'Smart Script Detection', rtl: false },
  { id: 'ur', label: 'Urdu', nativeLabel: 'اردو', rtl: true },
  { id: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', rtl: false },
  { id: 'en', label: 'English', nativeLabel: 'English', rtl: false },
  { id: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true },
];

export const CUSTOM_INSTRUCTION_PRESETS: {
  label: string;
  instruction: string;
}[] = [
  {
    label: 'Islamic Documentary (Urdu)',
    instruction:
      'Speak in a deep, mature male voice. Maintain a serious and respectful tone. Use natural pauses and clear Urdu pronunciation. Sound like a professional Islamic documentary narrator.',
  },
  {
    label: 'Heartfelt Reminder (Urdu/Arabic)',
    instruction:
      'Speak softly with sincere warmth and humility. Pause gently after meaningful phrases, pronounce Urdu and Arabic words accurately, and maintain a reflective, spiritual calm.',
  },
  {
    label: 'Instagram Reel Hook (Hindi/Urdu)',
    instruction:
      'Deliver the opening line with immediate presence and crisp clarity. Maintain engaging momentum, warm conversational realism, and clean emphasis on key ideas.',
  },
  {
    label: 'Long-Form Historical Storytelling',
    instruction:
      'Sound like a seasoned broadcast historian narrating a cinematic documentary. Rich voice resonance, unhurried cadence, dramatic stillness before pivotal moments.',
  },
];

export const NARRATION_TEMPLATES: NarrationTemplate[] = [
  {
    id: 'islamic-urdu-doc',
    title: 'Islamic Educational Documentary',
    category: 'Urdu · Deep Male',
    language: 'ur',
    voiceId: 'Charon',
    model: 'gemini-3.8-flash-tts',
    style: 'documentary',
    pace: 'slow',
    customInstruction:
      'Speak in a deep, mature male voice. Maintain a serious and respectful tone. Use natural pauses and clear Urdu pronunciation. Sound like a professional Islamic documentary narrator.',
    sampleText:
      'تاریخِ اسلام کے سنہرے ادوار میں علم اور حکمت کو عبادت کا درجہ حاصل تھا۔ بغداد، قرطبہ اور دمشق کے کتب خانے صرف کتابوں کے ذخیرے نہیں تھے، بلکہ وہ تہذیب اور انسانیت کی روشن میناریں تھیں۔\n\nآج بھی جب ہم ان عظیم مفکرین کی زندگیوں کا مطالعہ کرتے ہیں تو ایک سبق واضح نظر آتا ہے: حقیقی کامیابی ہمیشہ اخلاص، محنت اور صبر کے ساتھ جڑی ہوتی ہے۔',
  },
  {
    id: 'hindi-reel-story',
    title: 'Motivational Instagram Reel',
    category: 'Hindi · Storytelling',
    language: 'hi',
    voiceId: 'Fenrir',
    model: 'gemini-3.8-flash-lite-tts',
    style: 'inspirational',
    pace: 'measured_fast',
    customInstruction:
      'Speak with warm confidence and crisp Hindi diction. Keep natural rhythm suitable for a high-retention Instagram Reel.',
    sampleText:
      'ज़िंदगी में सबसे बड़ा बदलाव किसी एक बड़े दिन से नहीं आता, बल्कि उन छोटे-छोटे फैसलों से आता है जो आप हर रोज़ खामोशी से लेते हैं।\n\nजब दुनिया शोर मचा रही हो, तब अपने लक्ष्य पर शांत और अडिग रहना ही असली ताकत है।',
  },
  {
    id: 'english-documentary',
    title: 'Cinematic Documentary Intro',
    category: 'English · Broadcast',
    language: 'en',
    voiceId: 'Charon',
    model: 'gemini-3.8-flash-tts',
    style: 'documentary',
    pace: 'slow',
    customInstruction:
      'Deep, measured broadcast documentary voice with poised studio warmth, subtle gravity, and natural pauses between sentences.',
    sampleText:
      'Long before modern libraries or digital archives, caravans carried fragile manuscripts across deserts and mountain passes.\n\nEach page preserved more than ink on parchment; it carried the memory, discipline, and curiosity of an entire civilization.',
  },
  {
    id: 'arabic-reflection',
    title: 'Calm Arabic Reflection',
    category: 'Arabic · Serene',
    language: 'ar',
    voiceId: 'Charon',
    model: 'gemini-3.8-flash-tts',
    style: 'calm',
    pace: 'very_slow',
    customInstruction:
      'Speak in clear Modern Standard Arabic with respectful serenity, warm baritone resonance, and deliberate, peaceful pauses.',
    sampleText:
      'في زحمة الحياة وتتابع الأيام، يحتاج القلب إلى لحظة سكون يتأمل فيها نعم الله التي تحيط به من كل جانب.\n\nإن الطمأنينة الحقيقية لا تُشترى، بل تُزرع بالرضا والشكر وحسن الظن بالله.',
  },
];

export const LANGUAGE_PRONUNCIATION_GUIDANCE: Record<ResolvedLanguage, string> = {
  ur: 'Language: Urdu. Pronounce all Urdu words with authentic, crisp, natural standard Urdu articulation (including soft retroflex consonants, nasalized vowels, and Perso-Arabic vocabulary) and natural Urdu sentence intonation.',
  hi: 'Language: Hindi. Pronounce Hindi with clear, natural standard Hindustani/Hindi diction, proper syllable stress, and smooth conversational phrasing.',
  en: 'Language: English. Pronounce English with crisp, natural studio broadcast articulation and clear phrasing.',
  ar: 'Language: Arabic. Pronounce Arabic with clear, eloquent Modern Standard Arabic articulation (Fusha) and respectful rhythm.',
};

export function detectLanguageFromText(text: string): ResolvedLanguage {
  const sample = text.trim();
  if (!sample) return 'ur';

  // Count script characters
  let devanagariCount = 0;
  let urduSpecificCount = 0;
  let arabicBlockCount = 0;
  let latinCount = 0;

  for (const ch of sample) {
    const code = ch.charCodeAt(0);
    // Devanagari block (Hindi)
    if (code >= 0x0900 && code <= 0x097f) {
      devanagariCount++;
    } else if (
      // Urdu-distinctive characters: پ چ ژ ڈ ڑ ٹ گ ں ے ہ ھ ی ک
      'پچژڈڑٹگںےہھیکۓۂ'.includes(ch)
    ) {
      urduSpecificCount++;
      arabicBlockCount++;
    } else if (code >= 0x0600 && code <= 0x06ff) {
      arabicBlockCount++;
    } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      latinCount++;
    }
  }

  if (devanagariCount > arabicBlockCount && devanagariCount > latinCount) {
    return 'hi';
  }
  if (arabicBlockCount >= latinCount && arabicBlockCount > 0) {
    // Distinguish Urdu from Arabic via Urdu-specific glyphs or common Urdu words
    if (
      urduSpecificCount >= 2 ||
      /\b(کے|کی|کا|ہے|ہیں|اور|میں|سے|کو|نہیں|تھا|تھی|کرتے)\b/.test(sample)
    ) {
      return 'ur';
    }
    return 'ar';
  }
  if (latinCount > 0) {
    return 'en';
  }
  return 'ur';
}

export function buildGeminiStyleInstruction(params: {
  styleId: SpeakingStyleId;
  paceId: SpeakingPaceId;
  language: ResolvedLanguage;
  customInstruction?: string;
}): string {
  const styleOption =
    SPEAKING_STYLES.find((s) => s.id === params.styleId) ?? SPEAKING_STYLES[0];
  const paceOption =
    SPEAKING_PACES.find((p) => p.id === params.paceId) ?? SPEAKING_PACES[2];
  const langGuide = LANGUAGE_PRONUNCIATION_GUIDANCE[params.language];

  const segments = [
    styleOption.promptDirective,
    paceOption.promptDirective,
    langGuide,
  ];

  const custom = params.customInstruction?.trim();
  if (custom) {
    segments.push(`Additional voice direction: ${custom}`);
  }

  return segments.join(' ');
}
