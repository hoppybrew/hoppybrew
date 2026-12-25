<template>
  <Card>
    <CardHeader>
      <CardTitle>Language</CardTitle>
      <CardDescription>The language of the menus and texts, in this browser</CardDescription>
    </CardHeader>
    <CardContent class="space-y-2">
      <Label for="app-language">Language</Label>
      <div class="md:max-w-sm"><LanguageSelect /></div>
      <p class="text-xs text-muted-foreground">
        Texts that are not translated yet are shown in English. Your recipes and
        notes stay as you wrote them.
      </p>
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
/** Settings > Language. */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import LanguageSelect from '@/components/LanguageSelect.vue'
</script>
