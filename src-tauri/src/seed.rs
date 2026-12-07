use crate::db::{set_setting, upsert_transaction};
use crate::models::{CreateSubscriptionInline, SaveTransactionInput};
use chrono::{Duration, Local};
use rusqlite::{params, Connection, Result};

pub fn load_sample_data(conn: &Connection) -> Result<()> {
    let now = Local::now();
    let d = |days_ago: i64, hour: u32, min: u32| -> String {
        let dt = (now - Duration::days(days_ago))
            .date_naive()
            .and_hms_opt(hour, min, 0)
            .unwrap();
        dt.format("%Y-%m-%dT%H:%M").to_string()
    };

    let sample_txs = vec![
        SaveTransactionInput {
            id: Some("tx-sample-1".into()),
            timestamp: d(25, 9, 30),
            amount: 145000.0,
            raw_expression: None,
            currency: Some("INR".into()),
            tx_type: "Income".into(),
            source_name: "TechCorp Salary".into(),
            category_id: Some("cat-salary".into()),
            category_name: None,
            payment_method_id: Some("pm-bank".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Monthly salary credit #sample".into()),
            created_by: Some("user".into()),
            create_subscription: None,
        },
        SaveTransactionInput {
            id: Some("tx-sample-2".into()),
            timestamp: d(24, 10, 15),
            amount: 18000.0,
            raw_expression: None,
            currency: Some("INR".into()),
            tx_type: "Expense".into(),
            source_name: "Apartment Landlord".into(),
            category_id: Some("cat-rent".into()),
            category_name: None,
            payment_method_id: Some("pm-upi".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Monthly house rent #sample".into()),
            created_by: Some("user".into()),
            create_subscription: Some(CreateSubscriptionInline {
                frequency: "Monthly".into(),
                custom_interval_days: None,
                next_due_date: (now + Duration::days(6)).format("%Y-%m-%d").to_string(),
                mode: "RemindConfirm".into(),
            }),
        },
        SaveTransactionInput {
            id: Some("tx-sample-3".into()),
            timestamp: d(18, 20, 45),
            amount: 580.0,
            raw_expression: Some("340 + 120 * 2".into()),
            currency: Some("INR".into()),
            tx_type: "Expense".into(),
            source_name: "Swiggy".into(),
            category_id: Some("cat-food".into()),
            category_name: None,
            payment_method_id: Some("pm-upi".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Biryani + desserts with friends #sample".into()),
            created_by: Some("user".into()),
            create_subscription: None,
        },
        SaveTransactionInput {
            id: Some("tx-sample-4".into()),
            timestamp: d(15, 14, 20),
            amount: 4299.0,
            raw_expression: None,
            currency: Some("INR".into()),
            tx_type: "Expense".into(),
            source_name: "Amazon India".into(),
            category_id: Some("cat-shopping".into()),
            category_name: None,
            payment_method_id: Some("pm-amazon-pl".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Wireless mechanical keyboard & desk mat #sample".into()),
            created_by: Some("user".into()),
            create_subscription: None,
        },
        SaveTransactionInput {
            id: Some("tx-sample-5".into()),
            timestamp: d(12, 19, 10),
            amount: 2450.0,
            raw_expression: Some("1850 + 600".into()),
            currency: Some("INR".into()),
            tx_type: "Expense".into(),
            source_name: "Zepto Instamart".into(),
            category_id: Some("cat-groceries".into()),
            category_name: None,
            payment_method_id: Some("pm-hdfc-cc".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Weekly groceries & coffee beans #sample".into()),
            created_by: Some("user".into()),
            create_subscription: None,
        },
        SaveTransactionInput {
            id: Some("tx-sample-6".into()),
            timestamp: d(10, 11, 0),
            amount: 649.0,
            raw_expression: None,
            currency: Some("INR".into()),
            tx_type: "Expense".into(),
            source_name: "Netflix".into(),
            category_id: Some("cat-subs".into()),
            category_name: None,
            payment_method_id: Some("pm-hdfc-cc".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Netflix 4K monthly plan #sample".into()),
            created_by: Some("user".into()),
            create_subscription: Some(CreateSubscriptionInline {
                frequency: "Monthly".into(),
                custom_interval_days: None,
                next_due_date: (now + Duration::days(20)).format("%Y-%m-%d").to_string(),
                mode: "AutoLog".into(),
            }),
        },
        SaveTransactionInput {
            id: Some("tx-sample-7".into()),
            timestamp: d(8, 17, 30),
            amount: 1500.0,
            raw_expression: None,
            currency: Some("INR".into()),
            tx_type: "OtherIn".into(),
            source_name: "Rahul (Friend Split)".into(),
            category_id: Some("cat-transfer".into()),
            category_name: None,
            payment_method_id: Some("pm-upi".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Weekend trip fuel reimbursement #sample".into()),
            created_by: Some("user".into()),
            create_subscription: None,
        },
        SaveTransactionInput {
            id: Some("tx-sample-8".into()),
            timestamp: d(5, 16, 0),
            amount: 2000.0,
            raw_expression: None,
            currency: Some("INR".into()),
            tx_type: "BillSettlement".into(),
            source_name: "Amazon Pay Later Bill".into(),
            category_id: Some("cat-settlement".into()),
            category_name: None,
            payment_method_id: Some("pm-upi".into()),
            payment_method_name: None,
            settles_method_id: Some("pm-amazon-pl".into()),
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Partial settlement of Amazon Pay Later due #sample".into()),
            created_by: Some("user".into()),
            create_subscription: None,
        },
        SaveTransactionInput {
            id: Some("tx-sample-9".into()),
            timestamp: d(2, 21, 15),
            amount: 420.0,
            raw_expression: Some("210 * 2".into()),
            currency: Some("INR".into()),
            tx_type: "Expense".into(),
            source_name: "Uber".into(),
            category_id: Some("cat-transport".into()),
            category_name: None,
            payment_method_id: Some("pm-upi".into()),
            payment_method_name: None,
            settles_method_id: None,
            settles_method_name: None,
            subscription_id: None,
            notes: Some("Airport drop & metro feeder #sample".into()),
            created_by: Some("agent:antigravity".into()),
            create_subscription: None,
        },
    ];

    for item in sample_txs {
        upsert_transaction(conn, &item)?;
    }

    conn.execute(
        "INSERT OR IGNORE INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
         VALUES ('audit-sample-1', ?1, 'antigravity', 'create', 'Logged ₹420.00 for Uber (Travel & Commute) via UPI', '{\"createdIds\":[\"tx-sample-9\"]}', 0)",
        params![d(2, 21, 15)],
    )?;

    set_setting(conn, "sample_data_loaded", "true")?;
    Ok(())
}

pub fn clear_sample_data(conn: &Connection) -> Result<()> {
    conn.execute(
        "DELETE FROM transactions WHERE id LIKE 'tx-sample-%' OR notes LIKE '%#sample%'",
        [],
    )?;
    conn.execute(
        "DELETE FROM subscriptions WHERE notes LIKE '%#sample%'",
        [],
    )?;
    conn.execute(
        "DELETE FROM agent_audit_log WHERE id = 'audit-sample-1'",
        [],
    )?;
    conn.execute(
        "DELETE FROM sources WHERE id NOT IN (
            SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL AND pending_delete = 0
         ) AND id NOT IN (
            SELECT DISTINCT source_id FROM subscriptions WHERE source_id IS NOT NULL
         )",
        [],
    )?;
    set_setting(conn, "sample_data_loaded", "false")?;
    Ok(())
}
