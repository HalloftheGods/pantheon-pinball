<script setup lang="ts">
import { ref } from 'vue';
import type { ScoreRow } from '@/game/scores';
import { vFocus } from './focus';
import ScoreList from './ScoreList.vue';

defineProps<{ score: number; bestCombo: number; canEnter: boolean; rows: ScoreRow[] }>();
const emit = defineEmits<{ again: []; menu: []; save: [name: string] }>();
const name = ref('');
const save = (): void => emit('save', name.value.trim().toUpperCase() || 'UNKNOWN');
</script>

<template>
  <section class="cover" aria-label="Game over">
    <div class="panel">
      <h2>Game over</h2>
      <p class="final">{{ score.toLocaleString('en-US') }}</p>
      <p class="quiet">Best combo x{{ bestCombo }}</p>
      <form v-if="canEnter" @submit.prevent="save">
        <label>High score! Your name <input v-model="name" v-focus maxlength="10" autocomplete="off" /></label>
        <button class="play">Save</button>
      </form>
      <template v-else>
        <ScoreList :rows />
        <div class="actions">
          <button v-focus class="play" @click="$emit('again')">Play again</button>
          <button @click="$emit('menu')">Menu</button>
        </div>
      </template>
    </div>
  </section>
</template>
