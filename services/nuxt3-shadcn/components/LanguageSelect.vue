<template>
  <Select :model-value="chosen" @update:model-value="choose">
    <SelectTrigger id="app-language" data-testid="app-language">
      <SelectValue placeholder="Select language" />
    </SelectTrigger>
    <SelectContent translate="no">
      <SelectItem v-for="language in LANGUAGES" :key="language.code" :value="language.code" :lang="language.code">
        {{ language.name }}
      </SelectItem>
    </SelectContent>
  </Select>
</template>

<script setup lang="ts">
/** The app's language, in this browser: Settings, and the welcome page. */
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { isLanguage, LANGUAGES, storedLanguage, switchLanguage } from '@/lib/translate'

const chosen = storedLanguage()

const choose = (code: unknown) => {
  if (isLanguage(code) && code !== chosen) switchLanguage(code)
}
</script>
