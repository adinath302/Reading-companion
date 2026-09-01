"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { LANGUAGE_LABELS, EXPLANATION_LEVELS, type SupportedLanguage, type ExplanationLevel } from "@/types/domain";

interface Settings {
  preferredLanguage: SupportedLanguage;
  explanationLevel: ExplanationLevel;
  ttsVoice: string;
  ttsSpeed: number;
  autoPlayAnswers: boolean;
}

const TTS_VOICES = [
  { id: "alloy", name: "Alloy" },
  { id: "ash", name: "Ash" },
  { id: "ballad", name: "Ballad" },
  { id: "coral", name: "Coral" },
  { id: "echo", name: "Echo" },
  { id: "fable", name: "Fable" },
  { id: "nova", name: "Nova" },
  { id: "onyx", name: "Onyx" },
  { id: "sage", name: "Sage" },
  { id: "shimmer", name: "Shimmer" },
  { id: "verse", name: "Verse" },
];

const LEVEL_LABELS: Record<ExplanationLevel, string> = {
  very_simple: "Very Simple — beginner",
  simple: "Simple — conversational",
  normal: "Normal — balanced",
  detailed: "Detailed — thorough",
};

export function SettingsForm() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setSettings(data.settings);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      if (!settings) return;
      const next = { ...settings, ...patch };
      setSettings(next);
      setSaving(true);
      setSaved(false);
      try {
        await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } finally {
        setSaving(false);
      }
    },
    [settings],
  );

  if (loading || !settings) {
    return <div className="p-8 text-zinc-500">Loading settings…</div>;
  }

  return (
    <div className="space-y-6">
      {/* Language */}
      <Card>
        <CardHeader>
          <CardTitle>Language</CardTitle>
          <CardDescription>
            The language the AI uses when explaining words and concepts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Preferred language</Label>
            <Select
              value={settings.preferredLanguage}
              onValueChange={(v) => update({ preferredLanguage: v as SupportedLanguage })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(LANGUAGE_LABELS) as [SupportedLanguage, string][]).map(
                  ([code, label]) => (
                    <SelectItem key={code} value={code}>
                      {label}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Explanation Level */}
      <Card>
        <CardHeader>
          <CardTitle>Explanation Level</CardTitle>
          <CardDescription>
            How detailed the AI explanations should be. You can also say
            &ldquo;make it simpler&rdquo; or &ldquo;explain in more detail&rdquo;
            during a conversation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Level</Label>
            <Select
              value={settings.explanationLevel}
              onValueChange={(v) => update({ explanationLevel: v as ExplanationLevel })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPLANATION_LEVELS.map((level) => (
                  <SelectItem key={level} value={level}>
                    {LEVEL_LABELS[level]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Voice */}
      <Card>
        <CardHeader>
          <CardTitle>Voice</CardTitle>
          <CardDescription>
            Choose the voice for text-to-speech responses.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Voice</Label>
            <Select
              value={settings.ttsVoice}
              onValueChange={(v) => update({ ttsVoice: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TTS_VOICES.map((voice) => (
                  <SelectItem key={voice.id} value={voice.id}>
                    {voice.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Speed</Label>
              <span className="text-sm text-zinc-500">{settings.ttsSpeed.toFixed(1)}x</span>
            </div>
            <Slider
              value={[settings.ttsSpeed]}
              onValueChange={([v]) => update({ ttsSpeed: v })}
              min={0.5}
              max={2.0}
              step={0.1}
            />
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Slow</span>
              <span>Normal</span>
              <span>Fast</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Playback */}
      <Card>
        <CardHeader>
          <CardTitle>Playback</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Auto-play answers</Label>
              <p className="text-sm text-zinc-500">
                Automatically speak answers when ready
              </p>
            </div>
            <Button
              variant={settings.autoPlayAnswers ? "default" : "outline"}
              size="sm"
              onClick={() => update({ autoPlayAnswers: !settings.autoPlayAnswers })}
            >
              {settings.autoPlayAnswers ? "On" : "Off"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Save indicator */}
      <div className="flex items-center gap-2 text-sm">
        {saving && <span className="text-zinc-400">Saving…</span>}
        {saved && <span className="text-green-500">Saved!</span>}
      </div>
    </div>
  );
}
