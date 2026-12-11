locals {
  app_name    = "sm"
  listen_port = 8080

  env_vars_common = [
    {
      name  = "NODE_ENV"
      value = "production"
    },
    # The Fastify app reads HOST and PORT directly from env
    {
      name  = "HOST"
      value = "0.0.0.0"
    },
    {
      name  = "PORT"
      value = tostring(local.listen_port)
    },
    # Values aligned with the WEU session-manager configuration.
    {
      name  = "FETCH_KEEPALIVE_ENABLED"
      value = "true"
    },
    {
      name  = "FETCH_KEEPALIVE_SOCKET_ACTIVE_TTL"
      value = "110000"
    },
    {
      name  = "FETCH_KEEPALIVE_MAX_SOCKETS"
      value = "128"
    },
    {
      name  = "FETCH_KEEPALIVE_MAX_FREE_SOCKETS"
      value = "10"
    },
    {
      name  = "FETCH_KEEPALIVE_FREE_SOCKET_TIMEOUT"
      value = "30000"
    },
    {
      name  = "FETCH_KEEPALIVE_TIMEOUT"
      value = "60000"
    },
    {
      name  = "APPLICATIONINSIGHTS_CONNECTION_STRING"
      value = azurerm_key_vault_secret.sm_application_insights_connection_string.versionless_id
    },
    {
      name  = "APPLICATIONINSIGHTS_ENTRA_ID_AUTH_ENABLED"
      value = "true"
    },
    # Session Cosmos DB - accessed via managed identity
    {
      name  = "COSMOSDB_URI"
      value = var.session_cosmos.account_uri
    },
    {
      name  = "COSMOSDB_NAME"
      value = azurerm_cosmosdb_sql_database.session_manager.name
    },
    {
      name  = "COSMOSDB_SESSION_TOKEN_CONTAINER_NAME"
      value = azurerm_cosmosdb_sql_container.session_tokens.name
    },
    {
      name  = "COSMOSDB_ACTIVE_SESSION_CONTAINER_NAME"
      value = azurerm_cosmosdb_sql_container.active_sessions.name
    },
    {
      name  = "COSMOSDB_LOLLIPOP_ACTIVATION_CONTAINER_NAME"
      value = azurerm_cosmosdb_sql_container.lollipop_activations.name
    },
    # Service Bus configuration
    {
      name  = "AUTH_SESSIONS_TOPIC_NAME"
      value = var.service_bus.auth_session_topic_name
    },
    {
      name  = "SERVICE_BUS_HOSTNAME"
      value = var.service_bus.hostname
    },
    # Lollipop Revocations
    {
      name  = "LOLLIPOP_REVOCATION_QUEUE_STORAGE_URI"
      value = "https://${var.lollipop.storage_account.name}.queue.core.windows.net"
    },
    {
      name  = "LOLLIPOP_REVOCATION_QUEUE_NAME"
      value = var.lollipop.revocation_queue_name
    },
    # Platform Proxy Internal API
    {
      name  = "PLATFORM_PROXY_API_URL"
      value = var.platform_proxy.base_url
    },
    {
      name  = "PLATFORM_PROXY_API_BASE_PATH"
      value = var.platform_proxy.base_path
    },
    # Technical Locked Profiles table
    {
      name  = "TECHNICAL_LOCKED_PROFILES_STORAGE_ACCOUNT_URI"
      value = "https://${var.technical_locked_profiles.storage_account.name}.table.core.windows.net"
    },
    {
      name  = "TECHNICAL_LOCKED_PROFILES_TABLE_NAME"
      value = var.technical_locked_profiles.table_name
    },
    # Locked Profiles table
    {
      name  = "LOCKED_PROFILES_STORAGE_ACCOUNT_URI"
      value = "https://${var.locked_profiles.storage_account.name}.table.core.windows.net"
    },
    {
      name  = "LOCKED_PROFILES_TABLE_NAME"
      value = var.locked_profiles.table_name
    },
    # IO-Communication notification queue
    {
      name  = "PUSH_NOTIFICATIONS_QUEUE_STORAGE_URI"
      value = data.azurerm_storage_account.io_com.primary_queue_endpoint
    },
    {
      name  = "PUSH_NOTIFICATIONS_QUEUE_NAME"
      value = data.azurerm_storage_queue.push_notifications.name
    },
  ]

  env_vars_sm = [
    # Lollipop service
    {
      name  = "LOLLIPOP_API_URL"
      value = var.lollipop.base_url
    },
    {
      name  = "LOLLIPOP_API_BASE_PATH"
      value = var.lollipop.base_path
    },
    {
      name  = "LOLLIPOP_API_KEY"
      value = azurerm_key_vault_secret.sm_lollipop_api_key.versionless_id
    },
    # Profile service
    {
      name  = "IO_PROFILE_API_URL"
      value = var.io_profile.base_url
    },
    {
      name  = "IO_PROFILE_API_BASE_PATH"
      value = var.io_profile.base_path
    },
    {
      name  = "IO_PROFILE_API_KEY"
      value = azurerm_key_vault_secret.sm_io_profile_api_key.versionless_id
    },
    # Fast Login service
    {
      name  = "IO_FAST_LOGIN_API_URL"
      value = var.io_fast_login.base_url
    },
    {
      name  = "IO_FAST_LOGIN_API_BASE_PATH"
      value = var.io_fast_login.base_path
    },
    {
      name  = "IO_FAST_LOGIN_API_KEY"
      value = azurerm_key_vault_secret.sm_io_fast_login_api_key.versionless_id
    },
    {
      name  = "FF_FAST_LOGIN"
      value = "true"
    },
    # Session Manager Internal service
    {
      name  = "IO_SM_INT_API_URL"
      value = var.io_session_manager_internal.base_url
    },
    {
      name  = "IO_SM_INT_API_BASE_PATH"
      value = var.io_session_manager_internal.base_path
    },
    # {
    #   name  = "IO_SM_INT_API_KEY"
    #   value = azurerm_key_vault_secret.sm_io_sm_int_api_key.versionless_id
    # },
    {
      name  = "IO_SM_INT_API_KEY"
      value = "TODO"
    },
    # Redis
    # Authentication is Microsoft Entra ID only (no access key): the CA's
    # system-assigned identity is granted data-plane access via `ca_iam`.
    {
      name  = "REDIS_HOSTNAME"
      value = split(":", module.managed_redis.endpoint)[0]
    },
    {
      name  = "REDIS_PORT"
      value = split(":", module.managed_redis.endpoint)[1]
    },
    {
      name  = "REDIS_TLS_ENABLED"
      value = "true"
    },
    # One Identity configs
    {
      name  = "ONEID_PROD_CLIENT_ID"
      value = "4HWHRx-Wv19-cY-YL6Q1AgYVvx3h0Gw_SvtayZWJVVE"
    },
    {
      name  = "ONEID_PROD_CLIENT_SECRET"
      value = azurerm_key_vault_secret.sm_oneid_prod_client_secret.versionless_id
    },
    {
      name  = "ONEID_PROD_ISSUER"
      value = "https://io.oneid.pagopa.it"
    },
    {
      name  = "ONEID_PROD_REDIRECT_URI"
      value = "https://api-app.io.pagopa.it/api/auth/v2/callback"
    },
    {
      name  = "ONEID_UAT_CLIENT_ID"
      value = "XbFEUWXdvQGOU1usvMURZv4YWQjYFS0ggAk0xyFCEKc"
    },
    {
      name  = "ONEID_UAT_CLIENT_SECRET"
      value = azurerm_key_vault_secret.sm_oneid_uat_client_secret.versionless_id
    },
    {
      name  = "ONEID_UAT_ISSUER"
      value = "https://uat.io.oneid.pagopa.it"
    },
    {
      name  = "LOGIN_SUCCESS_REDIRECT_URL"
      value = "https://${trimsuffix(data.azurerm_dns_a_record.api_app_io_pagopa_it.fqdn, ".")}/profile.html"
    },
    {
      name  = "LOGIN_ERROR_REDIRECT_URL"
      value = "https://${trimsuffix(data.azurerm_dns_a_record.api_app_io_pagopa_it.fqdn, ".")}/error.html"
    },
    {
      name  = "ALLOW_BPD_IP_SOURCE_RANGE"
      value = azurerm_key_vault_secret.sm_allow_bpd_ip_source_range.versionless_id
    },
    {
      name  = "ALLOW_FIMS_IP_SOURCE_RANGE"
      value = azurerm_key_vault_secret.sm_allow_fims_ip_source_range.versionless_id
    },
    {
      name  = "ALLOW_PAGOPA_IP_SOURCE_RANGE"
      value = azurerm_key_vault_secret.sm_allow_pagopa_ip_source_range.versionless_id
    },
    {
      name  = "ALLOW_ZENDESK_IP_SOURCE_RANGE"
      value = azurerm_key_vault_secret.sm_allow_zendesk_ip_source_range.versionless_id
    },
    {
      name  = "JWT_ZENDESK_SUPPORT_TOKEN_EXPIRATION"
      value = "1200"
    },
    {
      name  = "JWT_ZENDESK_SUPPORT_TOKEN_ISSUER"
      value = "app-backend.io.italia.it"
    },
    {
      name  = "JWT_ZENDESK_SUPPORT_TOKEN_SECRET"
      value = azurerm_key_vault_secret.sm_zendesk_support_token_secret.versionless_id
    },
    {
      name  = "IDP_FRIENDLY_NAMES_PROD_URL"
      value = "https://assets.io.oneid.pagopa.it/assets/idpFriendlyNameList.json"
    },
    {
      name  = "IDP_FRIENDLY_NAMES_UAT_URL"
      value = "https://assets.uat.io.oneid.pagopa.it/assets/idpFriendlyNameList.json"
    },
    {
      name  = "IDP_FRIENDLY_NAMES_CACHE_TTL_SECONDS"
      value = "3600"
    },
    {
      name  = "IDP_FRIENDLY_NAMES_HTTP_TIMEOUT_SECONDS"
      value = "4"
    },
    {
      name  = "TEST_LOGIN_FISCAL_CODES_COMPRESSED"
      value = base64gzip(module.test_users.users.all)
    },
    {
      name  = "TEST_LOGIN_PASSWORD"
      value = azurerm_key_vault_secret.sm_test_login_password.versionless_id
    },
    {
      name  = "ONEID_UAT_ALLOWED_FISCAL_CODES"
      value = var.allowed_uat_oi_fiscal_codes_secret_id
    },
  ]

  env_vars_sm_int = [
    {
      name  = "ALLOWED_API_KEYS"
      value = azurerm_key_vault_secret.sm_int_allowed_api_keys.versionless_id
    },
    #########################################
    # IO Session Manager Internal Legacy    #
    # To be removed in post-rollout cleanup #
    #########################################
    {
      name  = "IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL"
      value = "${var.io_session_manager_internal.base_url}${var.io_session_manager_internal.base_path}"
    },
    {
      name  = "IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY"
      value = azurerm_key_vault_secret.sms_io_sm_int_weu_api_key.versionless_id
    },
    {
      name  = "IO_SESSION_MANAGER_INTERNAL_OI_FF_ALLOWED_FISCAL_CODES"
      value = azurerm_key_vault_secret.sm_internal_ff_allowed_fiscal_codes.versionless_id
    },
    #########################################
  ]
}
