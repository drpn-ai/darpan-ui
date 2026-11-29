<template>
  <!-- S99-122: the Slack bot token, asked by Add space (AddChatSpaceFlow) and the Notifications page's token popup.
       The test id comes in as a prop so each caller still names its own. -->
  <label class="wizard-input-shell">
    <span class="workflow-context-label">Bot user OAuth token</span>
    <input
      v-model="token"
      class="wizard-answer-control"
      name="slackBotToken"
      type="password"
      autocomplete="off"
      autocapitalize="none"
      spellcheck="false"
      placeholder="xoxb-..."
      :data-testid="testId"
      :disabled="disabled"
    />
  </label>
  <p class="section-note">Slack app ▸ OAuth &amp; Permissions ▸ Bot User OAuth Token.</p>
</template>

<script setup lang="ts">
defineProps<{ testId: string; disabled: boolean }>()

const token = defineModel<string>({ required: true })
</script>
