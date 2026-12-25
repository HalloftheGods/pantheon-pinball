<script setup lang="ts">
import type { ScoreRow } from '@/game/scores';

defineProps<{ rows: ScoreRow[] }>();
</script>

<template>
  <p v-if="rows.length === 0" class="quiet">No scores on this device yet.</p>
  <ol v-else class="scores">
    <li v-for="(row, i) in rows" :key="i">
      <span>{{ row.name }}</span>
      <span>{{ row.score.toLocaleString('en-US') }}</span>
    </li>
  </ol>
</template>
