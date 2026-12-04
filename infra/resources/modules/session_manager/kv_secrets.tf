resource "azurerm_key_vault_secret" "sm_lollipop_api_key" {
  name         = "sm-lollipop-api-key"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_io_profile_api_key" {
  name         = "sm-io-profile-api-key"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_io_fast_login_api_key" {
  name         = "sm-io-fast-login-api-key"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_internal_io_sm_int_api_key" {
  name         = "sm-internal-io-sm-int-api-key"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_internal_fiscal_codes_whitelist" {
  name         = "sm-internal-fiscal-codes-whitelist"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_oneid_prod_client_secret" {
  name         = "sm-oneid-prod-client-secret"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_oneid_uat_client_secret" {
  name         = "sm-oneid-uat-client-secret"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_zendesk_support_token_secret" {
  name         = "sm-zendesk-support-token-secret"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_test_login_password" {
  name         = "sm-test-login-password"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_allow_bpd_ip_source_range" {
  name         = "sm-allow-bpd-ip-source-range"
  key_vault_id = var.key_vault.id

  value_wo         = "0.0.0.0/0"
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_allow_fims_ip_source_range" {
  name         = "sm-allow-fims-ip-source-range"
  key_vault_id = var.key_vault.id

  value_wo         = "0.0.0.0/0"
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_allow_pagopa_ip_source_range" {
  name         = "sm-allow-pagopa-ip-source-range"
  key_vault_id = var.key_vault.id

  value_wo         = "0.0.0.0/0"
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_allow_zendesk_ip_source_range" {
  name         = "sm-allow-zendesk-ip-source-range"
  key_vault_id = var.key_vault.id

  value_wo         = "0.0.0.0/0"
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_application_insights_connection_string" {
  name         = "sm-application-insights-connection-string"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}

resource "azurerm_key_vault_secret" "sm_int_allowed_api_keys" {
  name         = "sm-int-allowed-api-keys"
  key_vault_id = var.key_vault.id

  value_wo         = ""
  value_wo_version = 1

  tags = var.tags
}
