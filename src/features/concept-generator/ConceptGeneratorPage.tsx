'use client';

import { motion } from 'framer-motion';
import { Lightbulb, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CREDIT_COSTS } from '@/types';

export function ConceptGeneratorPage() {
  const cost = CREDIT_COSTS.concept_generate;

  return (
    <div className="container mx-auto max-w-5xl px-4 md:px-6 py-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="space-y-8"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500">
            <Lightbulb className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Concept Generator</h1>
            <p className="text-sm text-muted-foreground">
              Explore design directions with AI-powered concept boards
            </p>
          </div>
          <Badge
            variant="outline"
            className="ml-auto border-pink-500/30 bg-pink-500/10 text-pink-300"
          >
            {cost} credits per concept
          </Badge>
        </div>

        <Card className="border-white/8 gradient-card-bg">
          <CardContent className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="h-16 w-16 rounded-xl bg-gradient-to-br from-pink-500/20 to-rose-500/20 flex items-center justify-center border border-pink-500/30">
              <Wand2 className="h-8 w-8 text-pink-400" />
            </div>
            <div className="text-center">
              <p className="font-semibold">Concept Generator module coming next</p>
              <p className="text-sm text-muted-foreground mt-1">
                This scaffold is ready for Phase 2 implementation
              </p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
