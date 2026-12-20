-- Reuse the durable page revision so completed draw reports change with every persisted input.
CREATE TRIGGER report_revision_forecasts AFTER INSERT OR UPDATE OR DELETE ON forecast_snapshots
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
CREATE TRIGGER report_revision_forecast_settlements AFTER INSERT OR UPDATE OR DELETE ON forecast_settlements
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
CREATE TRIGGER report_revision_user_tickets AFTER INSERT OR UPDATE OR DELETE ON user_ticket
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
CREATE TRIGGER report_revision_user_ticket_numbers AFTER INSERT OR UPDATE OR DELETE ON user_ticket_numbers
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
CREATE TRIGGER report_revision_suggestions AFTER INSERT OR UPDATE OR DELETE ON prediction_suggestions
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
CREATE TRIGGER report_revision_batches AFTER INSERT OR UPDATE OR DELETE ON prediction_user_batches
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
CREATE TRIGGER report_revision_batch_settlements AFTER INSERT OR UPDATE OR DELETE ON prediction_user_settlements
    FOR EACH ROW EXECUTE FUNCTION advance_page_job_revision();
