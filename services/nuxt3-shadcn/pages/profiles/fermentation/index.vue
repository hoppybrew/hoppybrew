<script setup lang="ts">
import { plural } from '~/lib/plural'
import { computed, ref, onMounted } from 'vue'
import { Button } from '@/components/ui/button'
import ListPage from '@/components/list/ListPage.vue'
import ListToolbar from '@/components/list/ListToolbar.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import MiniProfileCurve from '@/components/profiles/MiniProfileCurve.vue'
import ProfileKindList from '@/components/profiles/ProfileKindList.vue'
import { fermentationList } from '@/composables/profileLists'
import {
  useFermentationProfiles,
  type FermentationProfile,
} from '@/composables/useFermentationProfiles'
import { usePressureUnit } from '@/composables/usePressureUnit'
import { fermentationCurve } from '@/lib/profileKinds'
import { tx } from '@/lib/translate'

const { getAllProfiles, deleteProfile } = useFermentationProfiles()

const profiles = ref<FermentationProfile[]>([])
const loading = ref(false)
// `error` is a list that could not be loaded (shown instead of the list);
// `actionError` a delete that failed (shown above the list, which stays).
const error = ref<string | null>(null)
const actionError = ref<string | null>(null)
const searchQuery = ref('')
// Asks before a profile is deleted, in the app (#709); was the browser's
// confirm().
const confirmDialog = ref<InstanceType<typeof ConfirmDialog> | null>(null)

const filteredProfiles = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return profiles.value
  return profiles.value.filter(
    (p) => p.name?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)
  )
})

async function fetchProfiles() {
  loading.value = true
  error.value = null
  try {
    const response = await getAllProfiles()
    if (response.error.value) {
      error.value = response.error.value
    } else {
      profiles.value = response.data.value || []
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : tx('Failed to fetch profiles')
  } finally {
    loading.value = false
  }
}

async function handleDelete(id: number, name: string) {
  const ok = await confirmDialog.value?.ask({
    title: tx('Delete this fermentation profile?'),
    description: tx('"{0}" is deleted, with its steps. This cannot be undone.', [name]),
  })
  if (!ok) return
  actionError.value = null

  try {
    // A refused delete keeps the row and says why above the list, once: no
    // toast. The reply was not looked at, and the row went (#709).
    const response = await deleteProfile(id, { toastOnError: false })
    if (response.error.value) {
      actionError.value = response.error.value
      return
    }
    // Remove from local list
    profiles.value = profiles.value.filter((p) => p.id !== id)
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : tx('Failed to delete profile')
  }
}

const pressureFirst = usePressureUnit()
const list = computed(() => fermentationList(filteredProfiles.value, pressureFirst.value))

onMounted(fetchProfiles)
</script>

<template>
  <ListPage
    title="Fermentation Profiles"
    icon="lucide:timer"
    description="How warm the beer stands and for how long, sorted by what it does to the beer"
    :count="`${filteredProfiles.length} of ${plural(profiles.length, 'profile')}`"
    :loading="loading"
    loading-label="Loading profiles…"
    :error="error"
    :empty="profiles.length === 0"
    :no-matches="filteredProfiles.length === 0"
    empty-icon="lucide:timer"
    empty-title="No fermentation profiles found"
    empty-description="Create your first profile to get started."
    no-matches-title="No fermentation profiles match"
    @clear-filters="searchQuery = ''"
  >
    <template #actions>
      <Button as-child>
        <NuxtLink href="/profiles/fermentation/new">
          <Icon name="lucide:plus" class="mr-2 h-4 w-4" />
          New Profile
        </NuxtLink>
      </Button>
    </template>

    <!-- A failed delete: the list stays, the reason shows above it -->
    <template #notices>
      <div
        v-if="actionError"
        role="alert"
        class="bg-destructive/10 border border-destructive text-destructive px-4 py-3 rounded"
      >
        {{ actionError }}
      </div>
    </template>

    <template #toolbar>
      <ListToolbar v-model:search="searchQuery" placeholder="Search fermentation profiles..." />
    </template>

    <ProfileKindList
      :groups="list.groups" :link="(profile) => `/profiles/fermentation/${profile.id}`"
      @delete="(profile) => profile.id && handleDelete(profile.id, profile.name)">
      <template #picture="{ profile, kind }">
        <MiniProfileCurve :steps="fermentationCurve(profile.steps)" :span="list.spans[kind]" :low="list.low" :high="list.high" />
      </template>
    </ProfileKindList>

    <ConfirmDialog ref="confirmDialog" />
  </ListPage>
</template>
