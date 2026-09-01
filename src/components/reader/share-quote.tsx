"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Share2, Copy, Check, ExternalLink } from "lucide-react";

interface ShareQuoteProps {
  text: string;
  bookTitle?: string;
  pageNumber?: number;
}

export function ShareQuote({ text, bookTitle, pageNumber }: ShareQuoteProps) {
  const [copied, setCopied] = useState(false);

  const fullQuote = bookTitle
    ? `"${text}" — ${bookTitle}${pageNumber ? `, p.${pageNumber}` : ""}`
    : `"${text}"`;

  const handleCopy = useCallback(async () => {
    await navigator.clipboard.writeText(fullQuote);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [fullQuote]);

  const handleTwitter = useCallback(() => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullQuote)}`;
    window.open(url, "_blank", "width=600,height=400");
  }, [fullQuote]);

  const handleFacebook = useCallback(() => {
    const url = `https://www.facebook.com/sharer/sharer.php?quote=${encodeURIComponent(fullQuote)}`;
    window.open(url, "_blank", "width=600,height=400");
  }, [fullQuote]);

  const handleNativeShare = useCallback(async () => {
    if (navigator.share) {
      await navigator.share({ text: fullQuote });
    }
  }, [fullQuote]);

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={handleCopy}
        title="Copy quote"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={handleTwitter}
        title="Share on Twitter"
      >
        <ExternalLink className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={handleFacebook}
        title="Share on Facebook"
      >
        <Share2 className="h-3.5 w-3.5" />
      </Button>
      {"share" in navigator && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 lg:hidden"
          onClick={() => void handleNativeShare()}
          title="Share"
        >
          <Share2 className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
