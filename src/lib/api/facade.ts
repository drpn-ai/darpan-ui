import { callService } from './client'
import type {
  ApplyAuditChangeResponse,
  GetAgentConversationResponse,
  GetAgentStatusResponse,
  ListAuditChangeProposalsResponse,
  PlanAuditChangeResponse,
  RejectAuditChangeResponse,
  RevertAuditChangeResponse,
  SendAgentTurnPayload,
  SendAgentTurnResponse,
} from './agentTypes'
import type {
  GetAuditFindingResponse,
  GetAuditCheckExtractsResponse,
  AcknowledgeFindingResponse,
  UpdateAcknowledgementResponse,
  ReopenAcknowledgementResponse,
  SendFindingFeedbackResponse,
  GetFindingFeedbackResponse,
  GetAuditFindingsByOrderResponse,
  GetAuditReportResponse,
  GetAuditSettingsResponse,
  GetAuditProgressResponse,
  RetryAuditCheckResponse,
  GetAuditsResponse,
  RunAuditPayload,
  RunAuditResponse,
  SaveAuditSettingsPayload,
  SaveAuditSettingsResponse,
  CreateAuditPayload,
  CreateAuditResponse,
  AddAuditStatementPayload,
  AddAuditStatementResponse,
  VerifyAuditFindingResponse,
  VerifyAuditFindingsResponse,
  GetAuditRecheckProgressResponse,
  AuditLevel,
} from './auditTypes'
import type {
  GetTenantConfigVersionsResponse,
  PreviewTenantConfigRestoreResponse,
  RestoreTenantConfigVersionResponse,
  SnapshotTenantConfigResponse,
} from './configTypes'
import type {
  GetTenantQueryCatalogResponse,
  ListTenantQueriesResponse,
  ListTenantQuerySchedulesResponse,
  RunTenantQueryPayload,
  RunTenantQueryResponse,
  RunTenantQueryScheduleResponse,
  SaveTenantQueryPayload,
  SaveTenantQueryResponse,
  SaveTenantQuerySchedulePayload,
  SaveTenantQueryScheduleResponse,
  SaveTenantQueryPinsResponse,
  SendAgentQueryTurnResponse,
} from './scriptTypes'
import type {
  DeletePeakPeriodResponse,
  DeletePeakSyncResponse,
  DeletePeakRunTimeResponse,
  GetPeakPeriodResponse,
  ListPeakPeriodsResponse,
  SavePeakPeriodPayload,
  SavePeakPeriodResponse,
  SavePeakRunTimePayload,
  SavePeakRunTimeResponse,
  SavePeakSyncPayload,
  SavePeakSyncResponse,
} from './peakTypes'
import type {
  DeleteSyncPairResponse,
  GetRunPulseFlagsResponse,
  GetSyncPairResponse,
  ListSyncPairsResponse,
  SaveSyncPairPayload,
  SaveSyncPairResponse,
} from './pulseTypes'

import type {
  CreateRuleSetRunResponse,
  ChangeExpiredPasswordResponse,
  CompletePasswordResetResponse,
  GetPasswordResetStatusResponse,
  RequestPasswordResetResponse,
  SaveRecoveryEmailResponse,
  VerifyPasswordResetCodeResponse,
  ChangeOwnPasswordResponse,
  DeleteJsonSchemaResponse,
  DeleteNsAuthConfigResponse,
  DeleteSftpServerResponse,
  ListBinnedConnectionsResponse,
  RestoreConnectionResponse,
  DeleteOmsRestSourceConfigResponse,
  DeleteSavedRunResponse,
  DeleteShopifyAuthConfigResponse,
  BeginSlackInstallResponse,
  DeleteTenantChatSpaceResponse,
  DisconnectSlackWorkspaceResponse,
  GetSlackInstallResponse,
  ListSlackChannelsResponse,
  SaveSlackBotTokenResponse,
  FlattenJsonSchemaResponse,
  GetAutomationResponse,
  SetAutomationRunEmailResponse,
  SyncAutomationResponse,
  GetMappingResponse,
  GetGeneratedOutputResponse,
  GetReconciliationRunStatusPayload,
  GetReconciliationRunStatusResponse,
  GetActiveRunResultPayload,
  GetActiveRunResultResponse,
  GetGeneratedOutputDifferencesResponse,
  AcknowledgeRunRecordResponse,
  DeleteRunRecordAcknowledgementResponse,
  GetShopifyAuthConfigResponse,
  GetTenantSettingsResponse,
  GetUserNotificationDefaultResponse,
  GetJsonSchemaResponse,
  GrantConfigTenantAccessResponse,
  InferJsonSchemaResponse,
  ListAutomationExecutionsResponse,
  ListAutomationsResponse,
  ListAutomationSourceOptionsResponse,
  ListConfigTenantAccessResponse,
  ListEnumOptionsResponse,
  ListJsonSchemasResponse,
  ListNsAuthConfigsResponse,
  ListOmsRestSourceConfigsResponse,
  ListShopifyAuthConfigsResponse,
  ListGeneratedOutputsResponse,
  ListSavedRunsResponse,
  ListSftpServersResponse,
  ListSourceConfigEndpointsResponse,
  ListTenantChatSpacesResponse,
  ListTenantMembersResponse,
  LoginSessionResponse,
  LogoutSessionResponse,
  RevokeConfigTenantAccessResponse,
  GetCliLoginRequestResponse,
  ApproveCliLoginResponse,
  ListCliSessionsResponse,
  GetMyCliAccessResponse,
  RequestCliAccessResponse,
  RevokeCliSessionResponse,
  RunAutomationNowResponse,
  RunSavedRunDiffResponse,
  PauseAutomationResponse,
  ArchiveResponse,
  ResumeAutomationResponse,
  SaveAutomationResponse,
  SaveJsonSchemaTextResponse,
  SaveNsAuthConfigResponse,
  SaveOmsRestSourceConfigResponse,
  SaveDashboardPinnedSavedRunsResponse,
  SaveRuleSetRunResponse,
  SaveSavedRunNameResponse,
  SaveActiveTenantResponse,
  SaveTenantChatSpaceResponse,
  SaveTenantSettingsResponse,
  SaveUserNotificationDefaultResponse,
  SaveUserSettingsResponse,
  GetNotificationRoutesResponse,
  SetNotificationRouteResponse,
  SendChatSpaceTestResponse,
  SaveShopifyAuthConfigResponse,
  TestSourceConnectionResponse,
  SubscribeRunNotificationResponse,
  UnsubscribeRunNotificationResponse,
  CancelReconciliationRunResponse,
  VerifyOwnPasswordResponse,
  SaveMappingResponse,
  SaveRefinedSchemaResponse,
  SaveSftpServerResponse,
  SessionInfoResponse,
  VerifySignInCodeResponse,
  BeginTwoFactorSetupResponse,
  ConfirmTwoFactorSetupResponse,
  GetTwoFactorStatusResponse,
  CreateRecoveryCodesResponse,
  DisableTwoFactorResponse,
  BeginPasskeySignInResponse,
  BeginPasskeyProofResponse,
  BeginPasskeyFirstSignInResponse,
  FinishPasskeyFirstSignInResponse,
  BeginPasskeyRegistrationResponse,
  FinishPasskeyRegistrationResponse,
  RenamePasskeyResponse,
  DeletePasskeyResponse,
  StoreSourceConfigEndpointAccessResponse,
} from './types'
import type {
  ChangeExpiredPasswordPayload,
  CompletePasswordResetPayload,
  RequestPasswordResetPayload,
  SaveRecoveryEmailPayload,
  VerifyPasswordResetCodePayload,
  ChangeOwnPasswordPayload,
  ConfigTenantAccessMutationPayload,
  CliLoginCodePayload,
  ApproveCliLoginPayload,
  VerifySignInCodePayload,
  BeginTwoFactorSetupPayload,
  ConfirmTwoFactorSetupPayload,
  TwoFactorCodePayload,
  DisableTwoFactorPayload,
  BeginPasskeySignInPayload,
  BeginPasskeyRegistrationPayload,
  BeginPasskeyFirstSignInPayload,
  FinishPasskeyFirstSignInPayload,
  FinishPasskeyRegistrationPayload,
  RenamePasskeyPayload,
  DeletePasskeyPayload,
  RevokeCliSessionPayload,
  CreateRuleSetRunPayload,
  DeleteJsonSchemaPayload,
  DeleteNsAuthConfigPayload,
  DeleteOmsRestSourceConfigPayload,
  DeleteSavedRunPayload,
  DeleteShopifyAuthConfigPayload,
  DeleteTenantChatSpacePayload,
  DisconnectSlackWorkspacePayload,
  ListSlackChannelsPayload,
  SaveSlackBotTokenPayload,
  FlattenJsonSchemaPayload,
  GetAutomationPayload,
  SyncAutomationPayload,
  GetGeneratedOutputPayload,
  GetGeneratedOutputDifferencesPayload,
  GetJsonSchemaPayload,
  GetMappingPayload,
  ListAutomationSourceOptionsPayload,
  GetShopifyAuthConfigPayload,
  InferJsonSchemaFromCsvTextPayload,
  InferJsonSchemaFromTextPayload,
  ListAutomationExecutionsPayload,
  ListAutomationsPayload,
  ListConfigTenantAccessPayload,
  ListGeneratedOutputsPayload,
  ListJsonSchemasPayload,
  ListNsAuthConfigsPayload,
  ListOmsRestSourceConfigsPayload,
  ListSavedRunsPayload,
  ListBinnedConnectionsPayload,
  DeleteSftpServerPayload,
  RestoreNsAuthConfigPayload,
  RestoreSftpServerPayload,
  RestoreShopifyAuthConfigPayload,
  RestoreOmsRestSourceConfigPayload,
  ListSftpServersPayload,
  ListShopifyAuthConfigsPayload,
  ListSourceConfigEndpointsPayload,
  PauseAutomationPayload,
  ResumeAutomationPayload,
  RunAutomationNowPayload,
  RunSavedRunDiffPayload,
  SaveAutomationPayload,
  SaveDashboardPinnedSavedRunsPayload,
  SaveJsonSchemaTextPayload,
  SaveMappingPayload,
  SaveNsAuthConfigPayload,
  SaveOmsRestSourceConfigPayload,
  SaveRefinedSchemaPayload,
  SaveRuleSetRunPayload,
  SaveSavedRunNamePayload,
  SaveSftpServerPayload,
  SaveShopifyAuthConfigPayload,
  TestSourceConnectionPayload,
  SaveTenantChatSpacePayload,
  SaveTenantSettingsPayload,
  SaveUserNotificationDefaultPayload,
  SaveUserSettingsPayload,
  SetNotificationRoutePayload,
  SendChatSpaceTestPayload,
  StoreSourceConfigEndpointAccessPayload,
  SubscribeRunNotificationPayload,
  UnsubscribeRunNotificationPayload,
  CancelReconciliationRunPayload,
  GetAppContentResponse,
  GetMyPreferenceResponse,
  StoreMyPreferenceResponse,
  VerifyOwnPasswordPayload,
  ListGraphqlApiKeysResponse,
  CreateGraphqlApiKeyPayload,
  CreateGraphqlApiKeyResponse,
  RotateGraphqlApiKeyPayload,
  RotateGraphqlApiKeyResponse,
  DisableGraphqlApiKeyPayload,
  DisableGraphqlApiKeyResponse,
} from './facadeTypes'
import type {
  GetFlowchartExecutionResponse,
  GetFlowchartRunResponse,
  ImportNetSuiteChecksResponse,
  GetLifecycleOptionsResponse,
  SaveLifecyclePayload,
  SaveLifecycleResponse,
  LifecycleRule,
  LifecycleRuleOptionsResponse,
  LifecycleRulesResponse,
  LifecycleStageException,
  LifecycleStageExceptionsResponse,
  LifecycleDetail,
  LifecycleFinding,
  FlowchartQuestion,
  ListFlowchartExecutionsResponse,
  ListFlowchartRunsResponse,
  RunFlowchartPayload,
  RunFlowchartResponse,
  SaveFlowchartQuestionPayload,
  SaveFlowchartQuestionResponse,
  SaveFlowchartRunPayload,
  SaveFlowchartRunResponse,
} from './flowchartTypes'
import type { Schemas } from './generated'

type ParamsName = { [K in keyof Schemas]: K extends `${infer Name}Params` ? Name : never }[keyof Schemas]
/** The contract's params for one call (`Params<'GetAuditReport'>`): the backend's own declaration, so a payload cannot drift. */
type Params<Name extends ParamsName> = Schemas[`${Name}Params` & keyof Schemas]

// Cache-reset coordinator. The actual reset implementation is wired up in
// main.ts after Pinia is installed, so this module stays free of store
// imports (avoiding circular dependencies with referenceData store, which
// itself depends on settingsFacade defined below).
let _resetApiCache: (() => void) | null = null

export function setApiCacheReset(fn: () => void): void {
  _resetApiCache = fn
}

export function clearApiResponseCache(): void {
  _resetApiCache?.()
}

// A refused sign-in or setup step is answered as a completed call whose fields (challengeEnded, reason) decide the next
// screen.
const REFUSAL_IS_RESULT = { refusalIsResult: true } as const

const AUTH = {
  loginSession: 'facade.AuthFacadeServices.login#Session',
  getSessionInfo: 'facade.AuthFacadeServices.get#SessionInfo',
  saveActiveTenant: 'facade.AuthFacadeServices.save#ActiveTenant',
  saveUserSettings: 'facade.AuthFacadeServices.save#UserSettings',
  verifyOwnPassword: 'facade.AuthFacadeServices.verify#OwnPassword',
  changeOwnPassword: 'facade.AuthFacadeServices.change#OwnPassword',
  changeExpiredPassword: 'facade.AuthFacadeServices.change#ExpiredPassword',
  requestPasswordReset: 'facade.AuthFacadeServices.request#PasswordReset',
  verifyPasswordResetCode: 'facade.AuthFacadeServices.verify#PasswordResetCode',
  completePasswordReset: 'facade.AuthFacadeServices.complete#PasswordReset',
  saveRecoveryEmail: 'facade.AuthFacadeServices.save#RecoveryEmail',
  getPasswordResetStatus: 'facade.AuthFacadeServices.get#PasswordResetStatus',
  logoutSession: 'facade.AuthFacadeServices.logout#Session',
  verifySignInCode: 'facade.AuthFacadeServices.verify#SignInCode',
  beginTwoFactorSetup: 'facade.AuthFacadeServices.begin#TwoFactorSetup',
  confirmTwoFactorSetup: 'facade.AuthFacadeServices.confirm#TwoFactorSetup',
  getTwoFactorStatus: 'facade.AuthFacadeServices.get#TwoFactorStatus',
  createRecoveryCodes: 'facade.AuthFacadeServices.create#RecoveryCodes',
  disableTwoFactor: 'facade.AuthFacadeServices.disable#TwoFactor',
  beginPasskeySignIn: 'facade.AuthFacadeServices.begin#PasskeySignIn',
  beginPasskeyProof: 'facade.AuthFacadeServices.begin#PasskeyProof',
  beginPasskeyFirstSignIn: 'facade.AuthFacadeServices.begin#PasskeyFirstSignIn',
  finishPasskeyFirstSignIn: 'facade.AuthFacadeServices.finish#PasskeyFirstSignIn',
  beginPasskeyRegistration: 'facade.AuthFacadeServices.begin#PasskeyRegistration',
  finishPasskeyRegistration: 'facade.AuthFacadeServices.finish#PasskeyRegistration',
  renamePasskey: 'facade.AuthFacadeServices.rename#Passkey',
  deletePasskey: 'facade.AuthFacadeServices.delete#Passkey',
  getCliLoginRequest: 'facade.CliAuthFacadeServices.get#CliLoginRequest',
  approveCliLogin: 'facade.CliAuthFacadeServices.approve#CliLogin',
  listCliSessions: 'facade.CliAuthFacadeServices.list#CliSessions',
  revokeCliSession: 'facade.CliAuthFacadeServices.revoke#CliSession',
  getMyCliAccess: 'facade.CliAccessFacadeServices.get#MyCliAccess',
  requestCliAccess: 'facade.CliAccessFacadeServices.request#CliAccess',
}

const SETTINGS = {
  listEnumOptions: 'facade.SettingsFacadeServices.list#EnumOptions',
  getTenantSettings: 'facade.SettingsFacadeServices.get#TenantSettings',
  saveTenantSettings: 'facade.SettingsFacadeServices.save#TenantSettings',
  listTenantChatSpaces: 'facade.SettingsFacadeServices.list#TenantChatSpaces',
  listTenantMembers: 'facade.SettingsFacadeServices.list#TenantMembers',
  saveTenantChatSpace: 'facade.SettingsFacadeServices.save#TenantChatSpace',
  deleteTenantChatSpace: 'facade.SettingsFacadeServices.delete#TenantChatSpace',
  beginSlackInstall: 'facade.SlackFacadeServices.begin#SlackInstall',
  getSlackInstall: 'facade.SlackFacadeServices.get#SlackInstall',
  saveSlackBotToken: 'facade.SlackFacadeServices.save#SlackBotToken',
  listSlackChannels: 'facade.SlackFacadeServices.list#SlackChannels',
  disconnectSlackWorkspace: 'facade.SlackFacadeServices.disconnect#SlackWorkspace',
  getUserNotificationDefault: 'facade.SettingsFacadeServices.get#UserNotificationDefault',
  saveUserNotificationDefault: 'facade.SettingsFacadeServices.save#UserNotificationDefault',
  getNotificationRoutes: 'facade.SettingsFacadeServices.get#NotificationRoutes',
  setNotificationRoute: 'facade.SettingsFacadeServices.set#NotificationRoute',
  sendChatSpaceTest: 'facade.SettingsFacadeServices.send#ChatSpaceTest',
  listSftpServers: 'facade.SettingsFacadeServices.list#SftpServers',
  saveSftpServer: 'facade.SettingsFacadeServices.save#SftpServer',
  listNsAuthConfigs: 'facade.SettingsFacadeServices.list#NsAuthConfigs',
  saveNsAuthConfig: 'facade.SettingsFacadeServices.save#NsAuthConfig',
  deleteNsAuthConfig: 'facade.SettingsFacadeServices.delete#NsAuthConfig',
  listShopifyAuthConfigs: 'facade.ShopifyFacadeServices.list#ShopifyAuthConfigs',
  getShopifyAuthConfig: 'facade.ShopifyFacadeServices.get#ShopifyAuthConfig',
  saveShopifyAuthConfig: 'facade.ShopifyFacadeServices.save#ShopifyAuthConfig',
  deleteShopifyAuthConfig: 'facade.ShopifyFacadeServices.delete#ShopifyAuthConfig',
  listOmsRestSourceConfigs: 'facade.HotWaxOmsFacadeServices.list#HotWaxOmsRestSourceConfigs',
  saveOmsRestSourceConfig: 'facade.HotWaxOmsFacadeServices.save#HotWaxOmsRestSourceConfig',
  deleteOmsRestSourceConfig: 'facade.HotWaxOmsFacadeServices.delete#HotWaxOmsRestSourceConfig',
  // DAR-BE-420: the connection bin.
  listBinnedConnections: 'facade.SettingsFacadeServices.list#BinnedConnections',
  deleteSftpServer: 'facade.SettingsFacadeServices.delete#SftpServer',
  restoreNsAuthConfig: 'facade.SettingsFacadeServices.restore#NsAuthConfig',
  restoreSftpServer: 'facade.SettingsFacadeServices.restore#SftpServer',
  restoreShopifyAuthConfig: 'facade.ShopifyFacadeServices.restore#ShopifyAuthConfig',
  restoreOmsRestSourceConfig: 'facade.HotWaxOmsFacadeServices.restore#HotWaxOmsRestSourceConfig',
  testSourceConnection: 'facade.SettingsFacadeServices.test#SourceConnection',
  listConfigTenantAccess: 'facade.ConfigSharingFacadeServices.list#ConfigTenantAccess',
  grantConfigTenantAccess: 'facade.ConfigSharingFacadeServices.grant#ConfigTenantAccess',
  revokeConfigTenantAccess: 'facade.ConfigSharingFacadeServices.revoke#ConfigTenantAccess',
  listSourceConfigEndpoints: 'facade.SourceEndpointFacadeServices.list#SourceConfigEndpoints',
  storeSourceConfigEndpointAccess: 'facade.SourceEndpointFacadeServices.store#SourceConfigEndpointAccess',
  // DAR-DOCS-010: the tenant's public GraphQL API keys (tenant admin).
  listGraphqlApiKeys: 'facade.SettingsFacadeServices.list#GraphqlApiKeys',
  createGraphqlApiKey: 'facade.SettingsFacadeServices.create#GraphqlApiKey',
  rotateGraphqlApiKey: 'facade.SettingsFacadeServices.rotate#GraphqlApiKey',
  disableGraphqlApiKey: 'facade.SettingsFacadeServices.disable#GraphqlApiKey',
}

const JSON_SCHEMA = {
  list: 'facade.JsonSchemaFacadeServices.list#JsonSchemas',
  get: 'facade.JsonSchemaFacadeServices.get#JsonSchema',
  saveText: 'facade.JsonSchemaFacadeServices.save#JsonSchemaText',
  inferFromText: 'facade.JsonSchemaFacadeServices.infer#JsonSchemaFromText',
  inferFromCsvText: 'facade.JsonSchemaFacadeServices.infer#JsonSchemaFromCsvText',
  flatten: 'facade.JsonSchemaFacadeServices.flatten#JsonSchema',
  saveRefined: 'facade.JsonSchemaFacadeServices.save#RefinedSchema',
  delete: 'facade.JsonSchemaFacadeServices.delete#JsonSchema',
}

const RECONCILIATION = {
  createRuleSetRun: 'facade.ReconciliationFacadeServices.create#RuleSetRun',
  saveRuleSetRun: 'facade.ReconciliationFacadeServices.save#RuleSetRun',
  listSavedRuns: 'facade.ReconciliationFacadeServices.list#SavedRuns',
  getMapping: 'facade.ReconciliationFacadeServices.get#Mapping',
  saveMapping: 'facade.ReconciliationFacadeServices.save#Mapping',
  saveDashboardPinnedSavedRuns: 'facade.ReconciliationFacadeServices.save#DashboardPinnedSavedRuns',
  saveSavedRunName: 'facade.ReconciliationFacadeServices.save#SavedRunName',
  deleteSavedRun: 'facade.ReconciliationFacadeServices.delete#SavedRun',
  runSavedRunDiff: 'facade.ReconciliationFacadeServices.run#SavedRunDiff',
  listGeneratedOutputs: 'facade.ReconciliationFacadeServices.list#GeneratedOutputs',
  getGeneratedOutput: 'facade.ReconciliationFacadeServices.get#GeneratedOutput',
  getGeneratedOutputDifferences: 'facade.ReconciliationFacadeServices.get#GeneratedOutputDifferences',
  // DAR-BE-450: a record of a saved run, acknowledged until its remind day, and back to open.
  acknowledgeRunRecord: 'facade.ReconciliationFacadeServices.acknowledge#RunRecord',
  deleteRunRecordAcknowledgement: 'facade.ReconciliationFacadeServices.delete#RunRecordAcknowledgement',
  getReconciliationRunStatus: 'facade.ReconciliationFacadeServices.get#ReconciliationRunStatus',
  // DAR-BE-146: the run Run just started, found by one indexed read.
  getActiveRunResult: 'facade.ReconciliationFacadeServices.get#ActiveRunResult',
  // DAR-UI-048: the run flowchart.
  listReconciliations: 'facade.ReconciliationFacadeServices.list#Reconciliations',
  saveReconciliation: 'facade.ReconciliationFacadeServices.save#Reconciliation',
  getReconciliation: 'facade.ReconciliationFacadeServices.get#Reconciliation',
  saveReconciliationQuestion: 'facade.ReconciliationFacadeServices.save#ReconciliationQuestion',
  deleteReconciliationQuestion: 'facade.ReconciliationFacadeServices.delete#ReconciliationQuestion',
  runReconciliation: 'facade.ReconciliationFacadeServices.run#Reconciliation',
  getReconciliationExecution: 'facade.ReconciliationFacadeServices.get#ReconciliationExecution',
  listReconciliationExecutions: 'facade.ReconciliationFacadeServices.list#ReconciliationExecutions',
  importNetSuiteChecksAsRuns: 'facade.ReconciliationFacadeServices.import#NetSuiteChecksAsRuns',
  // DAR-UI-050: the lifecycle builder.
  getLifecycleOptions: 'facade.NetSuiteLifecycleFacadeServices.get#LifecycleOptions',
  saveLifecycle: 'facade.ReconciliationFacadeServices.save#Lifecycle',
  getLifecycleRuleOptions: 'facade.NetSuiteLifecycleFacadeServices.get#LifecycleRuleOptions',
  saveLifecycleRule: 'facade.ReconciliationFacadeServices.save#LifecycleRule',
  deleteLifecycleRule: 'facade.ReconciliationFacadeServices.delete#LifecycleRule',
  saveLifecycleStageException: 'facade.ReconciliationFacadeServices.save#LifecycleStageException',
  saveLifecycleDetails: 'facade.ReconciliationFacadeServices.save#LifecycleDetails',
  saveLifecycleFinding: 'facade.ReconciliationFacadeServices.save#LifecycleFinding',
  deleteLifecycleFinding: 'facade.ReconciliationFacadeServices.delete#LifecycleFinding',
  deleteLifecycleStageException: 'facade.ReconciliationFacadeServices.delete#LifecycleStageException',
  saveLifecycleStages: 'facade.ReconciliationFacadeServices.save#LifecycleStages',
  getLifecyclePlan: 'facade.ReconciliationFacadeServices.get#LifecyclePlan',
  listAutomations: 'facade.ReconciliationFacadeServices.list#Automations',
  getAutomation: 'facade.ReconciliationFacadeServices.get#Automation',
  saveAutomation: 'facade.ReconciliationFacadeServices.save#Automation',
  // DAR-BE-451. Who an automation's runs are emailed to; tenant admin only.
  setAutomationRunEmail: 'facade.ReconciliationFacadeServices.set#AutomationRunEmail',
  syncAutomation: 'facade.ReconciliationFacadeServices.sync#Automation',
  runAutomationNow: 'facade.ReconciliationFacadeServices.run#AutomationNow',
  pauseAutomation: 'facade.ReconciliationFacadeServices.pause#Automation',
  resumeAutomation: 'facade.ReconciliationFacadeServices.resume#Automation',
  // DAR-BE-061. The trash can, which archives rather than deletes. Distinct from pause: pausing
  // keeps an automation on the list, archiving takes it off.
  archiveAutomation: 'facade.ReconciliationFacadeServices.archive#Automation',
  listAutomationExecutions: 'facade.ReconciliationFacadeServices.list#AutomationExecutions',
  listAutomationSourceOptions: 'facade.ReconciliationFacadeServices.list#AutomationSourceOptions',
  subscribeRunNotification: 'facade.ReconciliationFacadeServices.subscribe#RunNotification',
  unsubscribeRunNotification: 'facade.ReconciliationFacadeServices.unsubscribe#RunNotification',
  cancelReconciliationRun: 'facade.ReconciliationFacadeServices.cancel#ReconciliationRun',
}

export const authFacade = {
  /** DAR-BE-459: `deviceToken` is this browser's, from an earlier sign-in reply (lib/deviceToken); sent only when kept. */
  loginSession(username: string, password: string, deviceToken?: string | null, signal?: AbortSignal): Promise<LoginSessionResponse> {
    return callService<LoginSessionResponse>(AUTH.loginSession, { username, password, ...(deviceToken ? { deviceToken } : {}) }, signal)
  },
  getSessionInfo(signal?: AbortSignal): Promise<SessionInfoResponse> {
    return callService<SessionInfoResponse>(AUTH.getSessionInfo, {}, signal)
  },
  saveActiveTenant(activeTenantUserGroupId: string, signal?: AbortSignal): Promise<SaveActiveTenantResponse> {
    return callService<SaveActiveTenantResponse>(AUTH.saveActiveTenant, { activeTenantUserGroupId }, signal, {
      withoutTabTenant: true,
    })
  },
  saveUserSettings(payload: SaveUserSettingsPayload, signal?: AbortSignal): Promise<SaveUserSettingsResponse> {
    return callService<SaveUserSettingsResponse>(AUTH.saveUserSettings, payload, signal)
  },
  verifyOwnPassword(payload: VerifyOwnPasswordPayload, signal?: AbortSignal): Promise<VerifyOwnPasswordResponse> {
    return callService<VerifyOwnPasswordResponse>(AUTH.verifyOwnPassword, payload, signal)
  },
  changeOwnPassword(payload: ChangeOwnPasswordPayload, signal?: AbortSignal): Promise<ChangeOwnPasswordResponse> {
    return callService<ChangeOwnPasswordResponse>(AUTH.changeOwnPassword, payload, signal)
  },
  /** Pre-session password change for an account login refuses until its password changes.
   *  Issues no token — the caller signs in normally afterwards with the new password. */
  changeExpiredPassword(payload: ChangeExpiredPasswordPayload, signal?: AbortSignal): Promise<ChangeExpiredPasswordResponse> {
    return callService<ChangeExpiredPasswordResponse>(AUTH.changeExpiredPassword, payload, signal)
  },
  requestPasswordReset(payload: RequestPasswordResetPayload, signal?: AbortSignal): Promise<RequestPasswordResetResponse> {
    return callService<RequestPasswordResetResponse>(AUTH.requestPasswordReset, payload, signal)
  },
  verifyPasswordResetCode(payload: VerifyPasswordResetCodePayload, signal?: AbortSignal): Promise<VerifyPasswordResetCodeResponse> {
    return callService<VerifyPasswordResetCodeResponse>(AUTH.verifyPasswordResetCode, payload, signal)
  },
  /** Issues no token — the caller signs in normally afterwards with the new password. */
  completePasswordReset(payload: CompletePasswordResetPayload, signal?: AbortSignal): Promise<CompletePasswordResetResponse> {
    return callService<CompletePasswordResetResponse>(AUTH.completePasswordReset, payload, signal)
  },
  saveRecoveryEmail(payload: SaveRecoveryEmailPayload, signal?: AbortSignal): Promise<SaveRecoveryEmailResponse> {
    return callService<SaveRecoveryEmailResponse>(AUTH.saveRecoveryEmail, payload, signal)
  },
  getPasswordResetStatus(signal?: AbortSignal): Promise<GetPasswordResetStatusResponse> {
    return callService<GetPasswordResetStatusResponse>(AUTH.getPasswordResetStatus, {}, signal)
  },
  logoutSession(signal?: AbortSignal): Promise<LogoutSessionResponse> {
    return callService<LogoutSessionResponse>(AUTH.logoutSession, {}, signal)
  },
  getCliLoginRequest(payload: CliLoginCodePayload, signal?: AbortSignal): Promise<GetCliLoginRequestResponse> {
    return callService<GetCliLoginRequestResponse>(AUTH.getCliLoginRequest, payload, signal)
  },
  // DAR-BE-264 two-factor. verify, begin and confirm are anonymous-all: a sign-in challenge token stands in for a session.
  // Their refusals are completed calls (ok false, errors, challengeEnded), returned rather than thrown.
  verifySignInCode(payload: VerifySignInCodePayload, signal?: AbortSignal): Promise<VerifySignInCodeResponse> {
    return callService<VerifySignInCodeResponse>(AUTH.verifySignInCode, payload, signal, REFUSAL_IS_RESULT)
  },
  beginTwoFactorSetup(payload: BeginTwoFactorSetupPayload, signal?: AbortSignal): Promise<BeginTwoFactorSetupResponse> {
    return callService<BeginTwoFactorSetupResponse>(AUTH.beginTwoFactorSetup, payload, signal, REFUSAL_IS_RESULT)
  },
  confirmTwoFactorSetup(payload: ConfirmTwoFactorSetupPayload, signal?: AbortSignal): Promise<ConfirmTwoFactorSetupResponse> {
    return callService<ConfirmTwoFactorSetupResponse>(AUTH.confirmTwoFactorSetup, payload, signal, REFUSAL_IS_RESULT)
  },
  getTwoFactorStatus(signal?: AbortSignal): Promise<GetTwoFactorStatusResponse> {
    return callService<GetTwoFactorStatusResponse>(AUTH.getTwoFactorStatus, {}, signal)
  },
  createRecoveryCodes(payload: TwoFactorCodePayload, signal?: AbortSignal): Promise<CreateRecoveryCodesResponse> {
    return callService<CreateRecoveryCodesResponse>(AUTH.createRecoveryCodes, payload, signal)
  },
  disableTwoFactor(payload: DisableTwoFactorPayload, signal?: AbortSignal): Promise<DisableTwoFactorResponse> {
    return callService<DisableTwoFactorResponse>(AUTH.disableTwoFactor, payload, signal)
  },
  // DAR-BE-270 passkeys. The sign-in and registration steps answer a refusal as a reply (reason, and challengeEnded where a
  // sign-in or setup challenge is in play); begin#PasskeyProof, rename and delete refuse as errors, like
  // create#RecoveryCodes.
  beginPasskeySignIn(payload: BeginPasskeySignInPayload, signal?: AbortSignal): Promise<BeginPasskeySignInResponse> {
    return callService<BeginPasskeySignInResponse>(AUTH.beginPasskeySignIn, payload, signal, REFUSAL_IS_RESULT)
  },
  beginPasskeyFirstSignIn(payload: BeginPasskeyFirstSignInPayload, signal?: AbortSignal): Promise<BeginPasskeyFirstSignInResponse> {
    return callService<BeginPasskeyFirstSignInResponse>(AUTH.beginPasskeyFirstSignIn, payload, signal, REFUSAL_IS_RESULT)
  },
  finishPasskeyFirstSignIn(payload: FinishPasskeyFirstSignInPayload, signal?: AbortSignal): Promise<FinishPasskeyFirstSignInResponse> {
    return callService<FinishPasskeyFirstSignInResponse>(AUTH.finishPasskeyFirstSignIn, payload, signal, REFUSAL_IS_RESULT)
  },
  beginPasskeyProof(signal?: AbortSignal): Promise<BeginPasskeyProofResponse> {
    return callService<BeginPasskeyProofResponse>(AUTH.beginPasskeyProof, {}, signal)
  },
  beginPasskeyRegistration(payload: BeginPasskeyRegistrationPayload, signal?: AbortSignal): Promise<BeginPasskeyRegistrationResponse> {
    return callService<BeginPasskeyRegistrationResponse>(AUTH.beginPasskeyRegistration, payload, signal, REFUSAL_IS_RESULT)
  },
  finishPasskeyRegistration(payload: FinishPasskeyRegistrationPayload, signal?: AbortSignal): Promise<FinishPasskeyRegistrationResponse> {
    return callService<FinishPasskeyRegistrationResponse>(AUTH.finishPasskeyRegistration, payload, signal, REFUSAL_IS_RESULT)
  },
  renamePasskey(payload: RenamePasskeyPayload, signal?: AbortSignal): Promise<RenamePasskeyResponse> {
    return callService<RenamePasskeyResponse>(AUTH.renamePasskey, payload, signal)
  },
  deletePasskey(payload: DeletePasskeyPayload, signal?: AbortSignal): Promise<DeletePasskeyResponse> {
    return callService<DeletePasskeyResponse>(AUTH.deletePasskey, payload, signal)
  },
  approveCliLogin(payload: ApproveCliLoginPayload, signal?: AbortSignal): Promise<ApproveCliLoginResponse> {
    return callService<ApproveCliLoginResponse>(AUTH.approveCliLogin, payload, signal)
  },
  listCliSessions(signal?: AbortSignal): Promise<ListCliSessionsResponse> {
    return callService<ListCliSessionsResponse>(AUTH.listCliSessions, {}, signal)
  },
  revokeCliSession(payload: RevokeCliSessionPayload, signal?: AbortSignal): Promise<RevokeCliSessionResponse> {
    return callService<RevokeCliSessionResponse>(AUTH.revokeCliSession, payload, signal)
  },
  // DAR-BE-209: the signed-in person's CLI access in the active tenant, and asking a Darpan admin for it.
  getMyCliAccess(signal?: AbortSignal): Promise<GetMyCliAccessResponse> {
    return callService<GetMyCliAccessResponse>(AUTH.getMyCliAccess, {}, signal)
  },
  requestCliAccess(reason?: string, signal?: AbortSignal): Promise<RequestCliAccessResponse> {
    const text = (reason ?? '').trim()
    return callService<RequestCliAccessResponse>(AUTH.requestCliAccess, text ? { reason: text } : {}, signal)
  },
}

export const settingsFacade = {
  listEnumOptions(enumTypeId: string, signal?: AbortSignal): Promise<ListEnumOptionsResponse> {
    return callService<ListEnumOptionsResponse>(SETTINGS.listEnumOptions, { enumTypeId }, signal)
  },
  getTenantSettings(signal?: AbortSignal): Promise<GetTenantSettingsResponse> {
    return callService<GetTenantSettingsResponse>(SETTINGS.getTenantSettings, {}, signal)
  },
  saveTenantSettings(payload: SaveTenantSettingsPayload, signal?: AbortSignal): Promise<SaveTenantSettingsResponse> {
    return callService<SaveTenantSettingsResponse>(SETTINGS.saveTenantSettings, payload, signal)
  },
  listTenantChatSpaces(signal?: AbortSignal): Promise<ListTenantChatSpacesResponse> {
    return callService<ListTenantChatSpacesResponse>(SETTINGS.listTenantChatSpaces, {}, signal)
  },
  listTenantMembers(signal?: AbortSignal): Promise<ListTenantMembersResponse> {
    return callService<ListTenantMembersResponse>(SETTINGS.listTenantMembers, {}, signal)
  },
  saveTenantChatSpace(payload: SaveTenantChatSpacePayload, signal?: AbortSignal): Promise<SaveTenantChatSpaceResponse> {
    return callService<SaveTenantChatSpaceResponse>(SETTINGS.saveTenantChatSpace, payload, signal)
  },
  deleteTenantChatSpace(payload: DeleteTenantChatSpacePayload, signal?: AbortSignal): Promise<DeleteTenantChatSpaceResponse> {
    return callService<DeleteTenantChatSpaceResponse>(SETTINGS.deleteTenantChatSpace, payload, signal)
  },
  beginSlackInstall(signal?: AbortSignal): Promise<BeginSlackInstallResponse> {
    return callService<BeginSlackInstallResponse>(SETTINGS.beginSlackInstall, {}, signal)
  },
  getSlackInstall(signal?: AbortSignal): Promise<GetSlackInstallResponse> {
    return callService<GetSlackInstallResponse>(SETTINGS.getSlackInstall, {}, signal)
  },
  saveSlackBotToken(payload: SaveSlackBotTokenPayload, signal?: AbortSignal): Promise<SaveSlackBotTokenResponse> {
    return callService<SaveSlackBotTokenResponse>(SETTINGS.saveSlackBotToken, payload, signal)
  },
  listSlackChannels(payload: ListSlackChannelsPayload, signal?: AbortSignal): Promise<ListSlackChannelsResponse> {
    return callService<ListSlackChannelsResponse>(SETTINGS.listSlackChannels, payload, signal)
  },
  disconnectSlackWorkspace(payload: DisconnectSlackWorkspacePayload, signal?: AbortSignal): Promise<DisconnectSlackWorkspaceResponse> {
    return callService<DisconnectSlackWorkspaceResponse>(SETTINGS.disconnectSlackWorkspace, payload, signal)
  },
  getUserNotificationDefault(signal?: AbortSignal): Promise<GetUserNotificationDefaultResponse> {
    return callService<GetUserNotificationDefaultResponse>(SETTINGS.getUserNotificationDefault, {}, signal)
  },
  saveUserNotificationDefault(payload: SaveUserNotificationDefaultPayload, signal?: AbortSignal): Promise<SaveUserNotificationDefaultResponse> {
    return callService<SaveUserNotificationDefaultResponse>(SETTINGS.saveUserNotificationDefault, payload, signal)
  },
  /** DAR-UI-123. The notifications grid: the tenant's spaces and where each thing that posts to chat posts. */
  getNotificationRoutes(signal?: AbortSignal): Promise<GetNotificationRoutesResponse> {
    return callService<GetNotificationRoutesResponse>(SETTINGS.getNotificationRoutes, {}, signal)
  },
  setNotificationRoute(payload: SetNotificationRoutePayload, signal?: AbortSignal): Promise<SetNotificationRouteResponse> {
    return callService<SetNotificationRouteResponse>(SETTINGS.setNotificationRoute, payload, signal)
  },
  sendChatSpaceTest(payload: SendChatSpaceTestPayload, signal?: AbortSignal): Promise<SendChatSpaceTestResponse> {
    return callService<SendChatSpaceTestResponse>(SETTINGS.sendChatSpaceTest, payload, signal)
  },
  /** DAR-DOCS-010. The active tenant's GraphQL API keys: names, state and dates, never a key. */
  listGraphqlApiKeys(signal?: AbortSignal): Promise<ListGraphqlApiKeysResponse> {
    return callService<ListGraphqlApiKeysResponse>(SETTINGS.listGraphqlApiKeys, {}, signal)
  },
  /** The reply's apiKey is the raw key, shown once: never cache, store or log it. */
  createGraphqlApiKey(payload: CreateGraphqlApiKeyPayload, signal?: AbortSignal): Promise<CreateGraphqlApiKeyResponse> {
    return callService<CreateGraphqlApiKeyResponse>(SETTINGS.createGraphqlApiKey, payload, signal)
  },
  /** The reply's apiKey is the new raw key, shown once; the old key works until oldKeyExpireDate. */
  rotateGraphqlApiKey(payload: RotateGraphqlApiKeyPayload, signal?: AbortSignal): Promise<RotateGraphqlApiKeyResponse> {
    return callService<RotateGraphqlApiKeyResponse>(SETTINGS.rotateGraphqlApiKey, payload, signal)
  },
  disableGraphqlApiKey(payload: DisableGraphqlApiKeyPayload, signal?: AbortSignal): Promise<DisableGraphqlApiKeyResponse> {
    return callService<DisableGraphqlApiKeyResponse>(SETTINGS.disableGraphqlApiKey, payload, signal)
  },
  listSftpServers(payload: ListSftpServersPayload, signal?: AbortSignal): Promise<ListSftpServersResponse> {
    return callService<ListSftpServersResponse>(SETTINGS.listSftpServers, payload, signal)
  },
  saveSftpServer(payload: SaveSftpServerPayload, signal?: AbortSignal): Promise<SaveSftpServerResponse> {
    return callService<SaveSftpServerResponse>(SETTINGS.saveSftpServer, payload, signal)
  },
  listNsAuthConfigs(payload: ListNsAuthConfigsPayload, signal?: AbortSignal): Promise<ListNsAuthConfigsResponse> {
    return callService<ListNsAuthConfigsResponse>(SETTINGS.listNsAuthConfigs, payload, signal)
  },
  saveNsAuthConfig(payload: SaveNsAuthConfigPayload, signal?: AbortSignal): Promise<SaveNsAuthConfigResponse> {
    return callService<SaveNsAuthConfigResponse>(SETTINGS.saveNsAuthConfig, payload, signal)
  },
  deleteNsAuthConfig(payload: DeleteNsAuthConfigPayload, signal?: AbortSignal): Promise<DeleteNsAuthConfigResponse> {
    return callService<DeleteNsAuthConfigResponse>(SETTINGS.deleteNsAuthConfig, payload, signal)
  },
  listShopifyAuthConfigs(payload: ListShopifyAuthConfigsPayload, signal?: AbortSignal): Promise<ListShopifyAuthConfigsResponse> {
    return callService<ListShopifyAuthConfigsResponse>(SETTINGS.listShopifyAuthConfigs, payload, signal)
  },
  getShopifyAuthConfig(payload: GetShopifyAuthConfigPayload, signal?: AbortSignal): Promise<GetShopifyAuthConfigResponse> {
    return callService<GetShopifyAuthConfigResponse>(SETTINGS.getShopifyAuthConfig, payload, signal)
  },
  saveShopifyAuthConfig(payload: SaveShopifyAuthConfigPayload, signal?: AbortSignal): Promise<SaveShopifyAuthConfigResponse> {
    return callService<SaveShopifyAuthConfigResponse>(SETTINGS.saveShopifyAuthConfig, payload, signal)
  },
  deleteShopifyAuthConfig(payload: DeleteShopifyAuthConfigPayload, signal?: AbortSignal): Promise<DeleteShopifyAuthConfigResponse> {
    return callService<DeleteShopifyAuthConfigResponse>(SETTINGS.deleteShopifyAuthConfig, payload, signal)
  },
  listOmsRestSourceConfigs(payload: ListOmsRestSourceConfigsPayload, signal?: AbortSignal): Promise<ListOmsRestSourceConfigsResponse> {
    return callService<ListOmsRestSourceConfigsResponse>(SETTINGS.listOmsRestSourceConfigs, payload, signal)
  },
  saveOmsRestSourceConfig(payload: SaveOmsRestSourceConfigPayload, signal?: AbortSignal): Promise<SaveOmsRestSourceConfigResponse> {
    // C4: a refusal carries `reason` (HEADERS_NOT_CARRIED) that the edit page acts on.
    return callService<SaveOmsRestSourceConfigResponse>(SETTINGS.saveOmsRestSourceConfig, payload, signal, REFUSAL_IS_RESULT)
  },
  deleteOmsRestSourceConfig(payload: DeleteOmsRestSourceConfigPayload, signal?: AbortSignal): Promise<DeleteOmsRestSourceConfigResponse> {
    return callService<DeleteOmsRestSourceConfigResponse>(SETTINGS.deleteOmsRestSourceConfig, payload, signal)
  },
  /** DAR-BE-420: the tenant's binned connections and its bin window (windowDays; empty = kept until restored). */
  listBinnedConnections(payload: ListBinnedConnectionsPayload = {}, signal?: AbortSignal): Promise<ListBinnedConnectionsResponse> {
    return callService<ListBinnedConnectionsResponse>(SETTINGS.listBinnedConnections, payload, signal)
  },
  deleteSftpServer(payload: DeleteSftpServerPayload, signal?: AbortSignal): Promise<DeleteSftpServerResponse> {
    return callService<DeleteSftpServerResponse>(SETTINGS.deleteSftpServer, payload, signal)
  },
  restoreNsAuthConfig(payload: RestoreNsAuthConfigPayload, signal?: AbortSignal): Promise<RestoreConnectionResponse> {
    return callService<RestoreConnectionResponse>(SETTINGS.restoreNsAuthConfig, payload, signal)
  },
  restoreSftpServer(payload: RestoreSftpServerPayload, signal?: AbortSignal): Promise<RestoreConnectionResponse> {
    return callService<RestoreConnectionResponse>(SETTINGS.restoreSftpServer, payload, signal)
  },
  restoreShopifyAuthConfig(payload: RestoreShopifyAuthConfigPayload, signal?: AbortSignal): Promise<RestoreConnectionResponse> {
    return callService<RestoreConnectionResponse>(SETTINGS.restoreShopifyAuthConfig, payload, signal)
  },
  restoreOmsRestSourceConfig(payload: RestoreOmsRestSourceConfigPayload, signal?: AbortSignal): Promise<RestoreConnectionResponse> {
    return callService<RestoreConnectionResponse>(SETTINGS.restoreOmsRestSourceConfig, payload, signal)
  },
  testSourceConnection(payload: TestSourceConnectionPayload, signal?: AbortSignal): Promise<TestSourceConnectionResponse> {
    return callService<TestSourceConnectionResponse>(SETTINGS.testSourceConnection, payload, signal)
  },
  listConfigTenantAccess(payload: ListConfigTenantAccessPayload, signal?: AbortSignal): Promise<ListConfigTenantAccessResponse> {
    return callService<ListConfigTenantAccessResponse>(SETTINGS.listConfigTenantAccess, payload, signal)
  },
  grantConfigTenantAccess(payload: ConfigTenantAccessMutationPayload, signal?: AbortSignal): Promise<GrantConfigTenantAccessResponse> {
    return callService<GrantConfigTenantAccessResponse>(SETTINGS.grantConfigTenantAccess, payload, signal)
  },
  revokeConfigTenantAccess(payload: ConfigTenantAccessMutationPayload, signal?: AbortSignal): Promise<RevokeConfigTenantAccessResponse> {
    return callService<RevokeConfigTenantAccessResponse>(SETTINGS.revokeConfigTenantAccess, payload, signal)
  },
  listSourceConfigEndpoints(payload: ListSourceConfigEndpointsPayload, signal?: AbortSignal): Promise<ListSourceConfigEndpointsResponse> {
    return callService<ListSourceConfigEndpointsResponse>(SETTINGS.listSourceConfigEndpoints, payload, signal)
  },
  storeSourceConfigEndpointAccess(payload: StoreSourceConfigEndpointAccessPayload, signal?: AbortSignal): Promise<StoreSourceConfigEndpointAccessResponse> {
    return callService<StoreSourceConfigEndpointAccessResponse>(SETTINGS.storeSourceConfigEndpointAccess, payload, signal)
  },
}

export const jsonSchemaFacade = {
  list(payload: ListJsonSchemasPayload, signal?: AbortSignal): Promise<ListJsonSchemasResponse> {
    return callService<ListJsonSchemasResponse>(JSON_SCHEMA.list, payload, signal)
  },
  get(payload: GetJsonSchemaPayload, signal?: AbortSignal): Promise<GetJsonSchemaResponse> {
    return callService<GetJsonSchemaResponse>(JSON_SCHEMA.get, payload, signal)
  },
  saveText(payload: SaveJsonSchemaTextPayload, signal?: AbortSignal): Promise<SaveJsonSchemaTextResponse> {
    return callService<SaveJsonSchemaTextResponse>(JSON_SCHEMA.saveText, payload, signal)
  },
  inferFromText(payload: InferJsonSchemaFromTextPayload, signal?: AbortSignal): Promise<InferJsonSchemaResponse> {
    return callService<InferJsonSchemaResponse>(JSON_SCHEMA.inferFromText, payload, signal)
  },
  inferFromCsvText(payload: InferJsonSchemaFromCsvTextPayload, signal?: AbortSignal): Promise<InferJsonSchemaResponse> {
    return callService<InferJsonSchemaResponse>(JSON_SCHEMA.inferFromCsvText, payload, signal)
  },
  flatten(payload: FlattenJsonSchemaPayload, signal?: AbortSignal): Promise<FlattenJsonSchemaResponse> {
    return callService<FlattenJsonSchemaResponse>(JSON_SCHEMA.flatten, payload, signal)
  },
  saveRefined(payload: SaveRefinedSchemaPayload, signal?: AbortSignal): Promise<SaveRefinedSchemaResponse> {
    return callService<SaveRefinedSchemaResponse>(JSON_SCHEMA.saveRefined, payload, signal)
  },
  delete(payload: DeleteJsonSchemaPayload, signal?: AbortSignal): Promise<DeleteJsonSchemaResponse> {
    return callService<DeleteJsonSchemaResponse>(JSON_SCHEMA.delete, payload, signal)
  },
}

// DAR-UI-058. The audit run: the assembler's JSON unchanged, so the screen reads what GraphQL and the CLI read.
const AUDIT = {
  getAudits: 'facade.AuditFacadeServices.get#Audits',
  getAuditReport: 'facade.AuditFacadeServices.get#AuditReport',
  getAuditFinding: 'facade.AuditFacadeServices.get#AuditFinding',
  getAuditCheckExtracts: 'facade.AuditFacadeServices.get#AuditCheckExtracts',
  getAuditFindingsByOrder: 'facade.AuditFacadeServices.get#AuditFindingsByOrder',
  getAuditSettings: 'facade.AuditFacadeServices.get#AuditSettings',
  getAuditProgress: 'facade.AuditFacadeServices.get#AuditProgress',
  retryAuditCheck: 'facade.AuditFacadeServices.retry#AuditCheck',
  saveAuditSettings: 'facade.AuditFacadeServices.save#AuditSettings',
  createAudit: 'facade.AuditFacadeServices.create#Audit',
  addAuditStatement: 'facade.AuditFacadeServices.add#AuditStatement',
  runAudit: 'facade.AuditFacadeServices.run#Audit',
  verifyAuditFinding: 'facade.AuditFacadeServices.verify#AuditFinding',
  verifyAuditFindings: 'facade.AuditFacadeServices.verify#AuditFindings',
  getAuditRecheckProgress: 'facade.AuditFacadeServices.get#AuditRecheckProgress',
  acknowledgeFinding: 'facade.AuditFacadeServices.acknowledge#AuditFinding',
  updateAcknowledgement: 'facade.AuditFacadeServices.update#AuditFindingAcknowledgement',
  reopenAcknowledgement: 'facade.AuditFacadeServices.delete#AuditFindingAcknowledgement',
  sendFindingFeedback: 'facade.AuditFacadeServices.send#AuditFindingFeedback',
  getFindingFeedback: 'facade.AuditFacadeServices.get#AuditFindingFeedback',
}

export const auditFacade = {
  getAudits(signal?: AbortSignal): Promise<GetAuditsResponse> {
    return callService<GetAuditsResponse>(AUDIT.getAudits, {}, signal)
  },
  getAuditReport(payload: Params<'GetAuditReport'>, signal?: AbortSignal): Promise<GetAuditReportResponse> {
    return callService<GetAuditReportResponse>(AUDIT.getAuditReport, payload, signal)
  },
  getAuditFinding(payload: Params<'GetAuditFinding'>, signal?: AbortSignal): Promise<GetAuditFindingResponse> {
    return callService<GetAuditFindingResponse>(AUDIT.getAuditFinding, payload, signal)
  },
  getAuditFindingsByOrder(
    // DAR-UI-171 / DAR-BE-442: date (with a period) reads the findings open on that morning, the ones its report counts.
    payload: { audit: string; statement?: string; state?: 'open' | 'acknowledged'; period?: string; priority?: AuditLevel; date?: string },
    signal?: AbortSignal,
  ): Promise<GetAuditFindingsByOrderResponse> {
    return callService<GetAuditFindingsByOrderResponse>(AUDIT.getAuditFindingsByOrder, payload, signal)
  },
  // DAR-UI-144. Acknowledge a row with a note and a remind choice; change it; reopen it; tell Darpan about a finding.
  acknowledgeFinding(findingId: string, note: string, remind: boolean, signal?: AbortSignal): Promise<AcknowledgeFindingResponse> {
    return callService<AcknowledgeFindingResponse>(AUDIT.acknowledgeFinding, { findingId, note, remind }, signal)
  },
  updateAcknowledgement(findingId: string, note: string, remind: boolean, signal?: AbortSignal): Promise<UpdateAcknowledgementResponse> {
    return callService<UpdateAcknowledgementResponse>(AUDIT.updateAcknowledgement, { findingId, note, remind }, signal)
  },
  reopenAcknowledgement(findingId: string, signal?: AbortSignal): Promise<ReopenAcknowledgementResponse> {
    return callService<ReopenAcknowledgementResponse>(AUDIT.reopenAcknowledgement, { findingId }, signal)
  },
  sendFindingFeedback(findingId: string, note: string, signal?: AbortSignal): Promise<SendFindingFeedbackResponse> {
    return callService<SendFindingFeedbackResponse>(AUDIT.sendFindingFeedback, { findingId, note }, signal)
  },
  getFindingFeedback(findingId: string, signal?: AbortSignal): Promise<GetFindingFeedbackResponse> {
    return callService<GetFindingFeedbackResponse>(AUDIT.getFindingFeedback, { findingId }, signal)
  },
  getAuditCheckExtracts(payload: Params<'GetAuditCheckExtracts'>, signal?: AbortSignal): Promise<GetAuditCheckExtractsResponse> {
    return callService<GetAuditCheckExtractsResponse>(AUDIT.getAuditCheckExtracts, payload, signal)
  },
  // DAR-UI-063. The settings gear and play button. save# and run# are writes, so callService drops the read cache.
  getAuditSettings(payload: Params<'GetAuditSettings'>, signal?: AbortSignal): Promise<GetAuditSettingsResponse> {
    return callService<GetAuditSettingsResponse>(AUDIT.getAuditSettings, payload, signal)
  },
  getAuditProgress(payload: Params<'GetAuditProgress'>, signal?: AbortSignal): Promise<GetAuditProgressResponse> {
    return callService<GetAuditProgressResponse>(AUDIT.getAuditProgress, payload, signal)
  },
  retryAuditCheck(payload: Params<'RetryAuditCheck'>, signal?: AbortSignal): Promise<RetryAuditCheckResponse> {
    return callService<RetryAuditCheckResponse>(AUDIT.retryAuditCheck, payload, signal)
  },
  saveAuditSettings(payload: SaveAuditSettingsPayload, signal?: AbortSignal): Promise<SaveAuditSettingsResponse> {
    return callService<SaveAuditSettingsResponse>(AUDIT.saveAuditSettings, payload, signal)
  },
  // DAR-UI-078. Make an audit, and add a statement to one.
  createAudit(payload: CreateAuditPayload, signal?: AbortSignal): Promise<CreateAuditResponse> {
    return callService<CreateAuditResponse>(AUDIT.createAudit, payload, signal)
  },
  addAuditStatement(payload: AddAuditStatementPayload, signal?: AbortSignal): Promise<AddAuditStatementResponse> {
    return callService<AddAuditStatementResponse>(AUDIT.addAuditStatement, payload, signal)
  },
  runAudit(payload: RunAuditPayload, signal?: AbortSignal): Promise<RunAuditResponse> {
    return callService<RunAuditResponse>(AUDIT.runAudit, payload, signal)
  },
  verifyAuditFinding(payload: Params<'VerifyAuditFinding'>, signal?: AbortSignal): Promise<VerifyAuditFindingResponse> {
    return callService<VerifyAuditFindingResponse>(AUDIT.verifyAuditFinding, payload, signal)
  },
  verifyAuditFindings(payload: Params<'VerifyAuditFindings'>, signal?: AbortSignal): Promise<VerifyAuditFindingsResponse> {
    return callService<VerifyAuditFindingsResponse>(AUDIT.verifyAuditFindings, payload, signal)
  },
  getAuditRecheckProgress(payload: Params<'GetAuditRecheckProgress'>, signal?: AbortSignal): Promise<GetAuditRecheckProgressResponse> {
    return callService<GetAuditRecheckProgressResponse>(AUDIT.getAuditRecheckProgress, payload, signal)
  },
}

// DAR-BE-160. The active tenant's audit config kept as versions, and restoring one.
const CONFIG = {
  snapshotTenantConfig: 'facade.TenantConfigFacadeServices.snapshot#TenantConfig',
  getTenantConfigVersions: 'facade.TenantConfigFacadeServices.get#TenantConfigVersions',
  previewTenantConfigRestore: 'facade.TenantConfigFacadeServices.preview#TenantConfigRestore',
  restoreTenantConfigVersion: 'facade.TenantConfigFacadeServices.restore#TenantConfigVersion',
} as const

export const configFacade = {
  snapshotTenantConfig(payload: Params<'SnapshotTenantConfig'> = {}, signal?: AbortSignal): Promise<SnapshotTenantConfigResponse> {
    return callService<SnapshotTenantConfigResponse>(CONFIG.snapshotTenantConfig, payload, signal)
  },
  getTenantConfigVersions(payload: Params<'GetTenantConfigVersions'> = {}, signal?: AbortSignal): Promise<GetTenantConfigVersionsResponse> {
    return callService<GetTenantConfigVersionsResponse>(CONFIG.getTenantConfigVersions, payload, signal)
  },
  previewTenantConfigRestore(payload: Params<'PreviewTenantConfigRestore'>, signal?: AbortSignal): Promise<PreviewTenantConfigRestoreResponse> {
    return callService<PreviewTenantConfigRestoreResponse>(CONFIG.previewTenantConfigRestore, payload, signal)
  },
  restoreTenantConfigVersion(payload: Params<'RestoreTenantConfigVersion'>, signal?: AbortSignal): Promise<RestoreTenantConfigVersionResponse> {
    return callService<RestoreTenantConfigVersionResponse>(CONFIG.restoreTenantConfigVersion, payload, signal)
  },
}

// DAR-BE-334. The active tenant's queries and their schedules (moqui-jexl), the read catalog, and a checked proposal.
const SCRIPT = {
  listTenantQueries: 'facade.TenantScriptFacadeServices.list#TenantQueries',
  saveTenantQuery: 'facade.TenantScriptFacadeServices.save#TenantQuery',
  deleteTenantQuery: 'facade.TenantScriptFacadeServices.delete#TenantQuery',
  runTenantQuery: 'facade.TenantScriptFacadeServices.run#TenantQuery',
  listTenantQuerySchedules: 'facade.TenantScriptFacadeServices.list#TenantQuerySchedules',
  saveTenantQuerySchedule: 'facade.TenantScriptFacadeServices.save#TenantQuerySchedule',
  runTenantQuerySchedule: 'facade.TenantScriptFacadeServices.run#TenantQuerySchedule',
  sendAgentQueryTurn: 'facade.AgentTurnFacadeServices.send#AgentQueryTurn',
  getTenantQueryCatalog: 'facade.TenantScriptFacadeServices.get#TenantQueryCatalog',
  saveTenantQueryPins: 'facade.TenantScriptFacadeServices.save#TenantQueryPins',
} as const

export const scriptFacade = {
  listTenantQueries(payload: Record<string, never> = {}, signal?: AbortSignal): Promise<ListTenantQueriesResponse> {
    return callService<ListTenantQueriesResponse>(SCRIPT.listTenantQueries, payload, signal)
  },
  saveTenantQuery(payload: SaveTenantQueryPayload, signal?: AbortSignal): Promise<SaveTenantQueryResponse> {
    return callService<SaveTenantQueryResponse>(SCRIPT.saveTenantQuery, payload, signal)
  },
  deleteTenantQuery(payload: Params<'DeleteTenantQuery'>, signal?: AbortSignal): Promise<Record<string, unknown>> {
    return callService<Record<string, unknown>>(SCRIPT.deleteTenantQuery, payload, signal)
  },
  /** A saved query, or the read and script given, on the tenant's data now; nothing is sent. */
  runTenantQuery(payload: RunTenantQueryPayload, signal?: AbortSignal): Promise<RunTenantQueryResponse> {
    return callService<RunTenantQueryResponse>(SCRIPT.runTenantQuery, payload, signal)
  },
  listTenantQuerySchedules(payload: Params<'ListTenantQuerySchedules'> = {}, signal?: AbortSignal): Promise<ListTenantQuerySchedulesResponse> {
    return callService<ListTenantQuerySchedulesResponse>(SCRIPT.listTenantQuerySchedules, payload, signal)
  },
  saveTenantQuerySchedule(payload: SaveTenantQuerySchedulePayload, signal?: AbortSignal): Promise<SaveTenantQueryScheduleResponse> {
    return callService<SaveTenantQueryScheduleResponse>(SCRIPT.saveTenantQuerySchedule, payload, signal)
  },
  /** send=false (default) previews; send=true delivers it now (its owner only) and records the run. */
  runTenantQuerySchedule(payload: Params<'RunTenantQuerySchedule'>, signal?: AbortSignal): Promise<RunTenantQueryScheduleResponse> {
    return callService<RunTenantQueryScheduleResponse>(SCRIPT.runTenantQuerySchedule, payload, signal)
  },
  /** The queries page's agent: one message; it proposes a query that has already run (queryProposal), never saves. */
  sendAgentQueryTurn(payload: Params<'SendAgentQueryTurn'>, signal?: AbortSignal): Promise<SendAgentQueryTurnResponse> {
    return callService<SendAgentQueryTurnResponse>(SCRIPT.sendAgentQueryTurn, payload, signal)
  },
  /** DAR-UI-138. What a query may read, by name: the tenant's kept datasets, saved runs and audits, with their fields. */
  getTenantQueryCatalog(signal?: AbortSignal): Promise<GetTenantQueryCatalogResponse> {
    return callService<GetTenantQueryCatalogResponse>(SCRIPT.getTenantQueryCatalog, {}, signal)
  },
  /** DAR-UI-138. The signed-in user's pinned queries for the active tenant, in order; unknown ids are dropped. */
  saveTenantQueryPins(payload: Params<'SaveTenantQueryPins'>, signal?: AbortSignal): Promise<SaveTenantQueryPinsResponse> {
    return callService<SaveTenantQueryPinsResponse>(SCRIPT.saveTenantQueryPins, payload, signal)
  },
}

// DAR-BE-328. The active tenant's peak periods and the run-time moves inside them.
const PEAK = {
  listPeakPeriods: 'facade.PeakPeriodFacadeServices.list#PeakPeriods',
  getPeakPeriod: 'facade.PeakPeriodFacadeServices.get#PeakPeriod',
  savePeakPeriod: 'facade.PeakPeriodFacadeServices.save#PeakPeriod',
  deletePeakPeriod: 'facade.PeakPeriodFacadeServices.delete#PeakPeriod',
  savePeakRunTime: 'facade.PeakPeriodFacadeServices.save#PeakPeriodRunTime',
  deletePeakRunTime: 'facade.PeakPeriodFacadeServices.delete#PeakPeriodRunTime',
  savePeakSync: 'facade.PeakPeriodFacadeServices.save#PeakPeriodSync',
  deletePeakSync: 'facade.PeakPeriodFacadeServices.delete#PeakPeriodSync',
} as const

export const peakFacade = {
  listPeakPeriods(signal?: AbortSignal): Promise<ListPeakPeriodsResponse> {
    return callService<ListPeakPeriodsResponse>(PEAK.listPeakPeriods, {}, signal)
  },
  getPeakPeriod(payload: Params<'GetPeakPeriod'>, signal?: AbortSignal): Promise<GetPeakPeriodResponse> {
    return callService<GetPeakPeriodResponse>(PEAK.getPeakPeriod, payload, signal)
  },
  savePeakPeriod(payload: SavePeakPeriodPayload, signal?: AbortSignal): Promise<SavePeakPeriodResponse> {
    return callService<SavePeakPeriodResponse>(PEAK.savePeakPeriod, payload, signal)
  },
  deletePeakPeriod(payload: Params<'DeletePeakPeriod'>, signal?: AbortSignal): Promise<DeletePeakPeriodResponse> {
    return callService<DeletePeakPeriodResponse>(PEAK.deletePeakPeriod, payload, signal)
  },
  savePeakRunTime(payload: SavePeakRunTimePayload, signal?: AbortSignal): Promise<SavePeakRunTimeResponse> {
    return callService<SavePeakRunTimeResponse>(PEAK.savePeakRunTime, payload, signal)
  },
  deletePeakRunTime(payload: Params<'DeletePeakPeriodRunTime'>, signal?: AbortSignal): Promise<DeletePeakRunTimeResponse> {
    return callService<DeletePeakRunTimeResponse>(PEAK.deletePeakRunTime, payload, signal)
  },
  savePeakSync(payload: SavePeakSyncPayload, signal?: AbortSignal): Promise<SavePeakSyncResponse> {
    return callService<SavePeakSyncResponse>(PEAK.savePeakSync, payload, signal)
  },
  deletePeakSync(payload: Params<'DeletePeakPeriodSync'>, signal?: AbortSignal): Promise<DeletePeakSyncResponse> {
    return callService<DeletePeakSyncResponse>(PEAK.deletePeakSync, payload, signal)
  },
}

// DAR-BE-328. Sync pulse: the active tenant's sync pairs (a daily check whose upstream orders are watched).
const PULSE = {
  listSyncPairs: 'facade.SyncPulseFacadeServices.list#SyncPairs',
  getSyncPair: 'facade.SyncPulseFacadeServices.get#SyncPair',
  saveSyncPair: 'facade.SyncPulseFacadeServices.save#SyncPair',
  deleteSyncPair: 'facade.SyncPulseFacadeServices.delete#SyncPair',
  getRunPulseFlags: 'facade.SyncPulseFacadeServices.get#RunPulseFlags',
} as const

export const pulseFacade = {
  listSyncPairs(signal?: AbortSignal): Promise<ListSyncPairsResponse> {
    return callService<ListSyncPairsResponse>(PULSE.listSyncPairs, {}, signal)
  },
  /** Without a syncPairId, only the pickers (automations, chatSpaces) for a new pair. */
  getSyncPair(payload: Params<'GetSyncPair'>, signal?: AbortSignal): Promise<GetSyncPairResponse> {
    return callService<GetSyncPairResponse>(PULSE.getSyncPair, payload, signal)
  },
  saveSyncPair(payload: SaveSyncPairPayload, signal?: AbortSignal): Promise<SaveSyncPairResponse> {
    return callService<SaveSyncPairResponse>(PULSE.saveSyncPair, payload, signal)
  },
  deleteSyncPair(payload: Params<'DeleteSyncPair'>, signal?: AbortSignal): Promise<DeleteSyncPairResponse> {
    return callService<DeleteSyncPairResponse>(PULSE.deleteSyncPair, payload, signal)
  },
  getRunPulseFlags(payload: Params<'GetRunPulseFlags'>, signal?: AbortSignal): Promise<GetRunPulseFlagsResponse> {
    return callService<GetRunPulseFlagsResponse>(PULSE.getRunPulseFlags, payload, signal)
  },
}

// DAR-BE-313. The mascot's words an admin edited or added, read once per tab behind the bundled ones.
const CONTENT = {
  getAppContent: 'facade.AppContentFacadeServices.get#AppContent',
}

export const contentFacade = {
  /** Global product copy, no tenant: answers any signed-in user. The app keeps its bundle if this fails. */
  getAppContent(signal?: AbortSignal): Promise<GetAppContentResponse> {
    return callService<GetAppContentResponse>(CONTENT.getAppContent, {}, signal)
  },
}

// DAR-UI-182. The signed-in person's own darpan.seen.* flags: what they have already been shown once (the New Year
// welcome). Fresh on purpose, never cachedRead: a cached "not seen" would play it twice.
const PREFERENCE = {
  getMyPreference: 'facade.UserPreferenceFacadeServices.get#MyPreference',
  storeMyPreference: 'facade.UserPreferenceFacadeServices.store#MyPreference',
}

export const preferenceFacade = {
  /** The flag's value, or null when it was never set. */
  async getMyPreference(preferenceKey: string, signal?: AbortSignal): Promise<string | null> {
    const result = await callService<GetMyPreferenceResponse>(PREFERENCE.getMyPreference, { preferenceKey }, signal)
    return result.preferenceValue ?? null
  },
  async storeMyPreference(preferenceKey: string, preferenceValue: string, signal?: AbortSignal): Promise<void> {
    // no page reads a seen flag, so the write keeps the read cache (it lands as the person arrives)
    await callService<StoreMyPreferenceResponse>(PREFERENCE.storeMyPreference, { preferenceKey, preferenceValue }, signal, { keepsReadCache: true })
  },
}

// DAR-BE-159 / DAR-BE-223. The embedded agent's panel (darpan-agent) and the drafted changes it proposes.
const AGENT = {
  getAgentStatus: 'facade.AgentTurnFacadeServices.get#AgentStatus',
  getAgentConversation: 'facade.AgentTurnFacadeServices.get#AgentConversation',
  sendAgentTurn: 'facade.AgentTurnFacadeServices.send#AgentTurn',
  planAuditChange: 'facade.AgentChangeFacadeServices.plan#AuditChange',
  applyAuditChange: 'facade.AgentChangeFacadeServices.apply#AuditChange',
  rejectAuditChange: 'facade.AgentChangeFacadeServices.reject#AuditChange',
  revertAuditChange: 'facade.AgentChangeFacadeServices.revert#AuditChange',
  listAuditChangeProposals: 'facade.AgentChangeFacadeServices.list#AuditChangeProposals',
}

export const agentFacade = {
  /** Whether the panel can offer the box: the tenant switch, the person's AI access, and whether they may approve. */
  getAgentStatus(payload: Record<string, never> = {}, signal?: AbortSignal): Promise<GetAgentStatusResponse> {
    return callService<GetAgentStatusResponse>(AGENT.getAgentStatus, payload, signal)
  },
  /** The person's own conversation, to reload the panel; another person's reads as not found. */
  getAgentConversation(payload: Params<'GetAgentConversation'>, signal?: AbortSignal): Promise<GetAgentConversationResponse> {
    return callService<GetAgentConversationResponse>(AGENT.getAgentConversation, payload, signal)
  },
  /** One message. Answers within the request (up to 4 minutes); a write, so it is never retried. */
  sendAgentTurn(payload: SendAgentTurnPayload, signal?: AbortSignal): Promise<SendAgentTurnResponse> {
    return callService<SendAgentTurnResponse>(AGENT.sendAgentTurn, payload, signal)
  },
  planAuditChange(payload: Params<'PlanAuditChange'>, signal?: AbortSignal): Promise<PlanAuditChangeResponse> {
    return callService<PlanAuditChangeResponse>(AGENT.planAuditChange, payload, signal)
  },
  /** Applies exactly the plan the person saw (planHash); a config version is kept before and after. */
  applyAuditChange(payload: Params<'ApplyAuditChange'>, signal?: AbortSignal): Promise<ApplyAuditChangeResponse> {
    return callService<ApplyAuditChangeResponse>(AGENT.applyAuditChange, payload, signal)
  },
  rejectAuditChange(payload: Params<'RejectAuditChange'>, signal?: AbortSignal): Promise<RejectAuditChangeResponse> {
    return callService<RejectAuditChangeResponse>(AGENT.rejectAuditChange, payload, signal)
  },
  /** Drafts the undo of an applied change as a new, planned proposal; it applies only when approved. */
  revertAuditChange(payload: Params<'RevertAuditChange'>, signal?: AbortSignal): Promise<RevertAuditChangeResponse> {
    return callService<RevertAuditChangeResponse>(AGENT.revertAuditChange, payload, signal)
  },
  /** DAR-UI-192. The tenant's proposals, newest first (at most 100); editors and admins only. */
  async listAuditChangeProposals(payload: Params<'ListAuditChangeProposals'>, signal?: AbortSignal): Promise<ListAuditChangeProposalsResponse> {
    const result = await callService<Partial<ListAuditChangeProposalsResponse>>(AGENT.listAuditChangeProposals, payload, signal)
    return { proposals: result.proposals ?? [] }
  },
}

export const reconciliationFacade = {
  createRuleSetRun(payload: CreateRuleSetRunPayload, signal?: AbortSignal): Promise<CreateRuleSetRunResponse> {
    return callService<CreateRuleSetRunResponse>(RECONCILIATION.createRuleSetRun, payload, signal)
  },
  saveRuleSetRun(payload: SaveRuleSetRunPayload, signal?: AbortSignal): Promise<SaveRuleSetRunResponse> {
    return callService<SaveRuleSetRunResponse>(RECONCILIATION.saveRuleSetRun, payload, signal)
  },
  listSavedRuns(payload: ListSavedRunsPayload, signal?: AbortSignal): Promise<ListSavedRunsResponse> {
    return callService<ListSavedRunsResponse>(RECONCILIATION.listSavedRuns, payload, signal)
  },
  getMapping(payload: GetMappingPayload, signal?: AbortSignal): Promise<GetMappingResponse> {
    return callService<GetMappingResponse>(RECONCILIATION.getMapping, payload, signal)
  },
  saveMapping(payload: SaveMappingPayload, signal?: AbortSignal): Promise<SaveMappingResponse> {
    return callService<SaveMappingResponse>(RECONCILIATION.saveMapping, payload, signal)
  },
  saveDashboardPinnedSavedRuns(payload: SaveDashboardPinnedSavedRunsPayload, signal?: AbortSignal): Promise<SaveDashboardPinnedSavedRunsResponse> {
    return callService<SaveDashboardPinnedSavedRunsResponse>(RECONCILIATION.saveDashboardPinnedSavedRuns, payload, signal)
  },
  saveSavedRunName(payload: SaveSavedRunNamePayload, signal?: AbortSignal): Promise<SaveSavedRunNameResponse> {
    return callService<SaveSavedRunNameResponse>(RECONCILIATION.saveSavedRunName, payload, signal)
  },
  deleteSavedRun(payload: DeleteSavedRunPayload, signal?: AbortSignal): Promise<DeleteSavedRunResponse> {
    return callService<DeleteSavedRunResponse>(RECONCILIATION.deleteSavedRun, payload, signal)
  },
  runSavedRunDiff(payload: RunSavedRunDiffPayload, signal?: AbortSignal): Promise<RunSavedRunDiffResponse> {
    return callService<RunSavedRunDiffResponse>(RECONCILIATION.runSavedRunDiff, payload, signal)
  },
  listGeneratedOutputs(payload: ListGeneratedOutputsPayload, signal?: AbortSignal): Promise<ListGeneratedOutputsResponse> {
    return callService<ListGeneratedOutputsResponse>(RECONCILIATION.listGeneratedOutputs, payload, signal)
  },
  getGeneratedOutput(payload: GetGeneratedOutputPayload, signal?: AbortSignal): Promise<GetGeneratedOutputResponse> {
    return callService<GetGeneratedOutputResponse>(RECONCILIATION.getGeneratedOutput, payload, signal)
  },
  getReconciliationRunStatus(
    payload: GetReconciliationRunStatusPayload,
    signal?: AbortSignal,
  ): Promise<GetReconciliationRunStatusResponse> {
    return callService<GetReconciliationRunStatusResponse>(RECONCILIATION.getReconciliationRunStatus, payload, signal)
  },
  getActiveRunResult(payload: GetActiveRunResultPayload, signal?: AbortSignal): Promise<GetActiveRunResultResponse> {
    return callService<GetActiveRunResultResponse>(RECONCILIATION.getActiveRunResult, payload, signal)
  },
  listReconciliations(signal?: AbortSignal): Promise<ListFlowchartRunsResponse> {
    return callService<ListFlowchartRunsResponse>(RECONCILIATION.listReconciliations, {}, signal)
  },
  saveReconciliation(payload: SaveFlowchartRunPayload, signal?: AbortSignal): Promise<SaveFlowchartRunResponse> {
    return callService<SaveFlowchartRunResponse>(RECONCILIATION.saveReconciliation, payload, signal)
  },
  getReconciliation(payload: Params<'GetReconciliation'>, signal?: AbortSignal): Promise<GetFlowchartRunResponse> {
    return callService<GetFlowchartRunResponse>(RECONCILIATION.getReconciliation, payload, signal)
  },
  saveReconciliationQuestion(payload: SaveFlowchartQuestionPayload, signal?: AbortSignal): Promise<SaveFlowchartQuestionResponse> {
    return callService<SaveFlowchartQuestionResponse>(RECONCILIATION.saveReconciliationQuestion, payload, signal)
  },
  deleteReconciliationQuestion(payload: Params<'DeleteReconciliationQuestion'>, signal?: AbortSignal): Promise<{ ok?: boolean }> {
    return callService<{ ok?: boolean }>(RECONCILIATION.deleteReconciliationQuestion, payload, signal)
  },
  runReconciliation(payload: RunFlowchartPayload, signal?: AbortSignal): Promise<RunFlowchartResponse> {
    return callService<RunFlowchartResponse>(RECONCILIATION.runReconciliation, payload, signal)
  },
  getReconciliationExecution(payload: Params<'GetReconciliationExecution'>, signal?: AbortSignal): Promise<GetFlowchartExecutionResponse> {
    return callService<GetFlowchartExecutionResponse>(RECONCILIATION.getReconciliationExecution, payload, signal)
  },
  listReconciliationExecutions(payload: Params<'ListReconciliationExecutions'>, signal?: AbortSignal): Promise<ListFlowchartExecutionsResponse> {
    return callService<ListFlowchartExecutionsResponse>(RECONCILIATION.listReconciliationExecutions, payload, signal)
  },
  importNetSuiteChecksAsRuns(signal?: AbortSignal): Promise<ImportNetSuiteChecksResponse> {
    return callService<ImportNetSuiteChecksResponse>(RECONCILIATION.importNetSuiteChecksAsRuns, {}, signal)
  },
  getLifecycleOptions(payload: Params<'GetLifecycleOptions'>, signal?: AbortSignal): Promise<GetLifecycleOptionsResponse> {
    return callService<GetLifecycleOptionsResponse>(RECONCILIATION.getLifecycleOptions, payload, signal)
  },
  saveLifecycle(payload: SaveLifecyclePayload, signal?: AbortSignal): Promise<SaveLifecycleResponse> {
    return callService<SaveLifecycleResponse>(RECONCILIATION.saveLifecycle, payload, signal)
  },
  getLifecycleRuleOptions(payload: { nsAuthConfigId: string; recordType: string; fieldId?: string; scope?: 'STAGE' | 'FINDING' }, signal?: AbortSignal): Promise<LifecycleRuleOptionsResponse> {
    return callService<LifecycleRuleOptionsResponse>(RECONCILIATION.getLifecycleRuleOptions, payload, signal)
  },
  saveLifecycleRule(payload: { reconciliationId: string } & Omit<LifecycleRule, 'valueLabel'>, signal?: AbortSignal): Promise<LifecycleRulesResponse> {
    return callService<LifecycleRulesResponse>(RECONCILIATION.saveLifecycleRule, payload, signal)
  },
  deleteLifecycleRule(payload: Params<'DeleteLifecycleRule'>, signal?: AbortSignal): Promise<LifecycleRulesResponse> {
    return callService<LifecycleRulesResponse>(RECONCILIATION.deleteLifecycleRule, payload, signal)
  },
  saveLifecycleFinding(payload: { reconciliationId: string } & Omit<LifecycleFinding, 'reconciliationRunId' | 'stageLabel' | 'label'>, signal?: AbortSignal): Promise<{ findings?: LifecycleFinding[] }> {
    return callService<{ findings?: LifecycleFinding[] }>(RECONCILIATION.saveLifecycleFinding, payload, signal)
  },
  deleteLifecycleFinding(payload: Params<'DeleteLifecycleFinding'>, signal?: AbortSignal): Promise<{ findings?: LifecycleFinding[] }> {
    return callService<{ findings?: LifecycleFinding[] }>(RECONCILIATION.deleteLifecycleFinding, payload, signal)
  },
  saveLifecycleDetails(payload: { reconciliationId: string; details: { fieldId: string; label: string }[] }, signal?: AbortSignal): Promise<{ details?: LifecycleDetail[] }> {
    return callService<{ details?: LifecycleDetail[] }>(RECONCILIATION.saveLifecycleDetails, payload, signal)
  },
  saveLifecycleStageException(payload: { reconciliationId: string } & Omit<LifecycleStageException, 'stageLabel'>, signal?: AbortSignal): Promise<LifecycleStageExceptionsResponse> {
    return callService<LifecycleStageExceptionsResponse>(RECONCILIATION.saveLifecycleStageException, payload, signal)
  },
  saveLifecycleStages(payload: Params<'SaveLifecycleStages'>, signal?: AbortSignal): Promise<{ reconciliationName?: string }> {
    return callService<{ reconciliationName?: string }>(RECONCILIATION.saveLifecycleStages, payload, signal)
  },
  /** DAR-UI-050. The questions these stages in this order would make, named as a save names them; nothing is saved. */
  getLifecyclePlan(payload: Params<'GetLifecyclePlan'>, signal?: AbortSignal): Promise<{ questions?: FlowchartQuestion[] }> {
    return callService<{ questions?: FlowchartQuestion[] }>(RECONCILIATION.getLifecyclePlan, payload, signal)
  },
  deleteLifecycleStageException(payload: Params<'DeleteLifecycleStageException'>, signal?: AbortSignal): Promise<LifecycleStageExceptionsResponse> {
    return callService<LifecycleStageExceptionsResponse>(RECONCILIATION.deleteLifecycleStageException, payload, signal)
  },
  getGeneratedOutputDifferences(
    payload: GetGeneratedOutputDifferencesPayload,
    signal?: AbortSignal,
  ): Promise<GetGeneratedOutputDifferencesResponse> {
    return callService<GetGeneratedOutputDifferencesResponse>(RECONCILIATION.getGeneratedOutputDifferences, payload, signal)
  },
  acknowledgeRunRecord(savedRunId: string, recordKey: string, note: string, remind: boolean, signal?: AbortSignal): Promise<AcknowledgeRunRecordResponse> {
    return callService<AcknowledgeRunRecordResponse>(RECONCILIATION.acknowledgeRunRecord, { savedRunId, recordKey, note, remind }, signal)
  },
  deleteRunRecordAcknowledgement(savedRunId: string, recordKey: string, signal?: AbortSignal): Promise<DeleteRunRecordAcknowledgementResponse> {
    return callService<DeleteRunRecordAcknowledgementResponse>(RECONCILIATION.deleteRunRecordAcknowledgement, { savedRunId, recordKey }, signal)
  },
  listAutomations(payload: ListAutomationsPayload, signal?: AbortSignal): Promise<ListAutomationsResponse> {
    return callService<ListAutomationsResponse>(RECONCILIATION.listAutomations, payload, signal)
  },
  getAutomation(payload: GetAutomationPayload, signal?: AbortSignal): Promise<GetAutomationResponse> {
    return callService<GetAutomationResponse>(RECONCILIATION.getAutomation, payload, signal)
  },
  saveAutomation(payload: SaveAutomationPayload, signal?: AbortSignal): Promise<SaveAutomationResponse> {
    return callService<SaveAutomationResponse>(RECONCILIATION.saveAutomation, payload, signal)
  },
  setAutomationRunEmail(payload: Params<'SetAutomationRunEmail'>, signal?: AbortSignal): Promise<SetAutomationRunEmailResponse> {
    return callService<SetAutomationRunEmailResponse>(RECONCILIATION.setAutomationRunEmail, payload, signal)
  },
  syncAutomation(payload: SyncAutomationPayload, signal?: AbortSignal): Promise<SyncAutomationResponse> {
    return callService<SyncAutomationResponse>(RECONCILIATION.syncAutomation, payload, signal)
  },
  runAutomationNow(payload: RunAutomationNowPayload, signal?: AbortSignal): Promise<RunAutomationNowResponse> {
    return callService<RunAutomationNowResponse>(RECONCILIATION.runAutomationNow, payload, signal)
  },
  archiveAutomation(payload: Params<'ArchiveAutomation'>, signal?: AbortSignal): Promise<ArchiveResponse> {
    return callService<ArchiveResponse>(RECONCILIATION.archiveAutomation, payload, signal)
  },
  pauseAutomation(payload: PauseAutomationPayload, signal?: AbortSignal): Promise<PauseAutomationResponse> {
    return callService<PauseAutomationResponse>(RECONCILIATION.pauseAutomation, payload, signal)
  },
  resumeAutomation(payload: ResumeAutomationPayload, signal?: AbortSignal): Promise<ResumeAutomationResponse> {
    return callService<ResumeAutomationResponse>(RECONCILIATION.resumeAutomation, payload, signal)
  },
  listAutomationExecutions(payload: ListAutomationExecutionsPayload, signal?: AbortSignal): Promise<ListAutomationExecutionsResponse> {
    return callService<ListAutomationExecutionsResponse>(RECONCILIATION.listAutomationExecutions, payload, signal)
  },
  listAutomationSourceOptions(signal?: AbortSignal, payload: ListAutomationSourceOptionsPayload = {}): Promise<ListAutomationSourceOptionsResponse> {
    return callService<ListAutomationSourceOptionsResponse>(RECONCILIATION.listAutomationSourceOptions, payload, signal)
  },
  subscribeRunNotification(payload: SubscribeRunNotificationPayload, signal?: AbortSignal): Promise<SubscribeRunNotificationResponse> {
    return callService<SubscribeRunNotificationResponse>(RECONCILIATION.subscribeRunNotification, payload, signal)
  },
  unsubscribeRunNotification(payload: UnsubscribeRunNotificationPayload, signal?: AbortSignal): Promise<UnsubscribeRunNotificationResponse> {
    return callService<UnsubscribeRunNotificationResponse>(RECONCILIATION.unsubscribeRunNotification, payload, signal)
  },
  cancelReconciliationRun(payload: CancelReconciliationRunPayload, signal?: AbortSignal): Promise<CancelReconciliationRunResponse> {
    return callService<CancelReconciliationRunResponse>(RECONCILIATION.cancelReconciliationRun, payload, signal)
  },
}
