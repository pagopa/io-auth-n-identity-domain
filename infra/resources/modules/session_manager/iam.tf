module "ca_iam" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 3.0"

  subscription_id = var.subscription_id
  principal_id    = module.sm_ca.principal_id

  key_vault = [{
    name                = var.key_vault.name
    resource_group_name = var.key_vault.resource_group_name
    description         = "Allow Session Manager Container App to read secrets"
    roles = {
      secrets = "reader"
    }
  }]

  storage_table = [
    {
      storage_account_name = var.locked_profiles.storage_account.name
      resource_group_name  = var.locked_profiles.storage_account.resource_group_name
      table_name           = var.locked_profiles.table_name
      role                 = "reader"
      description          = "Allow Session Manager Container App to read the locked profiles table"
    },
    {
      storage_account_name = var.technical_locked_profiles.storage_account.name
      resource_group_name  = var.technical_locked_profiles.storage_account.resource_group_name
      table_name           = var.technical_locked_profiles.table_name
      role                 = "reader"
      description          = "Allow Session Manager Container App to read the technical locked profiles table"
    }
  ]

  storage_queue = [
    {
      storage_account_name = data.azurerm_storage_account.io_com.name
      resource_group_name  = data.azurerm_storage_account.io_com.resource_group_name
      queue_name           = data.azurerm_storage_queue.push_notifications.name
      description          = "Allow Session Manager Container App to read from the IO-Communication notification queue (currently only for health checks purposes)"
      role                 = "reader"
    },
    {
      storage_account_name = data.azurerm_storage_account.io_com.name
      resource_group_name  = data.azurerm_storage_account.io_com.resource_group_name
      queue_name           = data.azurerm_storage_queue.push_notifications.name
      description          = "Allow Session Manager Container App to write to the IO-Communication notification queue"
      role                 = "writer"
    },
    {
      storage_account_name = var.lollipop.storage_account.name
      resource_group_name  = var.lollipop.storage_account.resource_group_name
      queue_name           = var.lollipop.revocation_queue_name
      description          = "Allow Session Manager Container App to read from the Lollipop revocation queue (currently only for health checks purposes)"
      role                 = "reader"
    },
    {
      storage_account_name = var.lollipop.storage_account.name
      resource_group_name  = var.lollipop.storage_account.resource_group_name
      queue_name           = var.lollipop.revocation_queue_name
      description          = "Allow Session Manager Container App to write to the Lollipop revocation queue"
      role                 = "writer"
    }
  ]

  managed_redis = [{
    id          = module.managed_redis.id
    role        = "writer"
    description = "Allow Session Manager Container App to read/write to the Azure Managed Redis cache"
  }]

  cosmos = [
    {
      account_name        = var.session_cosmos.account_name
      resource_group_name = var.session_cosmos.resource_group_name
      description         = "Allow Session Manager Container App to read/write the io-auth-SM CosmosDB database"
      role                = "writer"
      database            = azurerm_cosmosdb_sql_database.session_manager.name
      collections = [
        azurerm_cosmosdb_sql_container.session_tokens.name,
        azurerm_cosmosdb_sql_container.active_sessions.name,
        azurerm_cosmosdb_sql_container.lollipop_activations.name
      ]
    }
  ]

  service_bus = [
    {
      namespace_name      = var.service_bus.namespace_name
      resource_group_name = var.service_bus.resource_group_name
      description         = "Allow Session Manager Container App to send messages to the AUTH_SESSIONS topic"
      role                = "writer"
      topic_names         = [var.service_bus.auth_session_topic_name]
    }
  ]
}

module "sm_int_iam" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 3.0"

  subscription_id = var.subscription_id
  principal_id    = module.sm_int_ca.principal_id

  storage_table = [{
    storage_account_name = var.technical_locked_profiles.storage_account.name
    resource_group_name  = var.technical_locked_profiles.storage_account.resource_group_name
    table_name           = var.technical_locked_profiles.table_name
    role                 = "writer"
    description          = "Allow Session Manager Internal Container App to perform technical lock/unlock operations"
    },
    {
      storage_account_name = var.locked_profiles.storage_account.name
      resource_group_name  = var.locked_profiles.storage_account.resource_group_name
      table_name           = var.locked_profiles.table_name
      role                 = "reader"
      description          = "Allow Session Manager Internal Container App to read user-set locks"
    },
    {
      storage_account_name = var.locked_profiles.storage_account.name
      resource_group_name  = var.locked_profiles.storage_account.resource_group_name
      table_name           = var.locked_profiles.table_name
      role                 = "writer"
      description          = "Allow Session Manager Internal Container App to perform user lock/release-lock operations"
  }]

  storage_queue = [{
    storage_account_name = var.lollipop.storage_account.name
    resource_group_name  = var.lollipop.storage_account.resource_group_name
    queue_name           = var.lollipop.revocation_queue_name
    description          = "Allow Session Manager Internal Container App to write to the Lollipop revocation queue"
    role                 = "writer"
    }, {
    storage_account_name = var.lollipop.storage_account.name
    resource_group_name  = var.lollipop.storage_account.resource_group_name
    queue_name           = var.lollipop.revocation_queue_name
    description          = "Allow Session Manager Internal Container App to read Lollipop revocation queue properties for health checks"
    role                 = "reader"
    }, {
    storage_account_name = data.azurerm_storage_account.io_com.name
    resource_group_name  = data.azurerm_storage_account.io_com.resource_group_name
    queue_name           = data.azurerm_storage_queue.push_notifications.name
    description          = "Allow Session Manager Internal Container App to write to the IO-Communication notification queue"
    role                 = "writer"
    }, {
    storage_account_name = data.azurerm_storage_account.io_com.name
    resource_group_name  = data.azurerm_storage_account.io_com.resource_group_name
    queue_name           = data.azurerm_storage_queue.push_notifications.name
    description          = "Allow Session Manager Internal Container App to read from the IO-Communication notification queue (currently only for health checks purposes)"
    role                 = "reader"
  }]

  cosmos = [{
    account_name        = var.session_cosmos.account_name
    resource_group_name = var.session_cosmos.resource_group_name
    description         = "Allow Session Manager Internal Container App to read/write the io-auth-SM CosmosDB database"
    role                = "writer"
    database            = azurerm_cosmosdb_sql_database.session_manager.name
    collections = [
      azurerm_cosmosdb_sql_container.session_tokens.name,
      azurerm_cosmosdb_sql_container.active_sessions.name,
      azurerm_cosmosdb_sql_container.lollipop_activations.name
    ]
  }]

  service_bus = [{
    namespace_name      = var.service_bus.namespace_name
    resource_group_name = var.service_bus.resource_group_name
    description         = "Allow Session Manager Internal Container App to send messages to the AUTH_SESSIONS topic"
    role                = "writer"
    topic_names         = [var.service_bus.auth_session_topic_name]
  }]

  key_vault = [{
    name                = var.key_vault.name
    resource_group_name = var.key_vault.resource_group_name
    description         = "Allow Session Manager Internal Container App to read secrets"
    roles = {
      secrets = "reader"
    }
  }]
}

resource "azurerm_role_assignment" "sm_ca_appinsights_metrics_publisher" {
  scope                = var.application_insights.id
  role_definition_name = "Monitoring Metrics Publisher"
  principal_id         = module.sm_ca.principal_id
  description          = "Allow session manager container app to publish telemetry to Application Insights"
}

resource "azurerm_role_assignment" "sm_int_ca_appinsights_metrics_publisher" {
  scope                = var.application_insights.id
  role_definition_name = "Monitoring Metrics Publisher"
  principal_id         = module.sm_int_ca.principal_id
  description          = "Allow Session Manager Internal container app to publish telemetry to Application Insights"
}

